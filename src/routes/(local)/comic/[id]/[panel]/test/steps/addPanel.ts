import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import {
	addPanelDialog,
	addPanelField,
	addPanelThroughPopup,
	openAddPanel,
	recordCreatePanelBodies,
} from '../../../../../../../tests/e2e/addPanel';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { createComic, deletePanel, storedComic } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../../tests/e2e/keyboard';
import { panelRows } from '../../../../../../../tests/e2e/pages';
import { gotoPanel } from '../utils/characterReferences';

const panelList = (page: Page) =>
	page.getByRole('list', { name: m.panels() }).getByRole('listitem');
const buttonNamed = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** Start recording once per scenario, before the first panel is added. */
function bodies(page: Page, ctx: Ctx): string[] {
	ctx.createPanelBodies ??= recordCreatePanelBodies(page);
	return ctx.createPanelBodies;
}

async function openFirstPanel(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	const [first] = comic.panels;
	if (!first) {
		throw new Error('the comic has no panel');
	}
	await gotoPanel(page, comic.id, first.id);
}

const AFTER_FIRST = (page: Page) => buttonNamed(page, m.addPanelAfter({ number: 1 }));

async function addAfterFirst(page: Page, ctx: Ctx, instruction?: string) {
	bodies(page, ctx);
	await openFirstPanel(page, ctx);
	await addPanelThroughPopup(page, AFTER_FIRST(page), instruction);
	await expect(page.getByRole('progressbar')).toBeHidden();
	await expect(panelList(page)).toHaveCount(comicFrom(ctx).panels.length + 1);
}

When('I open its first panel and press {string}', async ({ page, ctx }, name: string) => {
	await openFirstPanel(page, ctx);
	await openAddPanel(page, buttonNamed(page, name));
});

Then(
	'I see the {string} popup with the field {string}, an {string} button and a {string} button',
	async ({ page }, popup: string, field: string, add: string, cancel: string) => {
		const dialog = addPanelDialog(page, popup);
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('textbox', { name: field })).toBeVisible();
		await expect(dialog.getByRole('button', { name: add, exact: true })).toBeVisible();
		await expect(dialog.getByRole('button', { name: cancel, exact: true })).toBeVisible();
	},
);

Then('focus is in {string}', async ({ page }, field: string) => {
	await expect(addPanelDialog(page).getByRole('textbox', { name: field })).toBeFocused();
});

When(
	'I add a panel after panel 1 with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await addAfterFirst(page, ctx, instruction);
	},
);

// Registered for both keywords: "When I add …" and "Given I added …" are one action.
Given(
	'I added a panel after panel 1 with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await addAfterFirst(page, ctx, instruction);
	},
);

When('I add a panel after panel 1 and leave the instruction empty', async ({ page, ctx }) => {
	await addAfterFirst(page, ctx);
});

Then('the popup closes and the new panel shows as panel 2', async ({ page, ctx }) => {
	await expect(addPanelDialog(page)).toBeHidden();
	await expect(panelList(page)).toHaveCount(comicFrom(ctx).panels.length + 1);
	await expect(
		page
			.getByRole('list', { name: m.panels() })
			.getByRole('link', { name: m.panel({ number: 2 }) }),
	).toBeVisible();
	await expect
		.poll(async () => (await storedComic(page, comicFrom(ctx).id)).panels.length)
		.toBe(comicFrom(ctx).panels.length + 1);
});

function sentInstruction(ctx: Ctx) {
	const sent = ctx.createPanelBodies ?? [];
	expect(sent, 'one create-panel request was sent').toHaveLength(1);
	// SvelteKit posts this form url-encoded, not as multipart.
	return new URLSearchParams(sent[0] ?? '').get('instruction') ?? '';
}

Then('the AI is told {string} for the new panel', async ({ ctx }, instruction: string) => {
	expect(sentInstruction(ctx)).toBe(instruction);
});

Then('the AI is given no instruction for the new panel', async ({ ctx }) => {
	expect(sentInstruction(ctx)).toBe('');
});

When(
	'I press {string}, type {string} and press {string}',
	async ({ page, ctx }, open: string, text: string, close: string) => {
		bodies(page, ctx);
		await openFirstPanel(page, ctx);
		await openAddPanel(page, buttonNamed(page, open));
		await typeInto(page, addPanelField(page), text);
		await activate(page, addPanelDialog(page).getByRole('button', { name: close, exact: true }));
	},
);

When('I press {string} and press Escape', async ({ page, ctx }, open: string) => {
	bodies(page, ctx);
	await openFirstPanel(page, ctx);
	await openAddPanel(page, buttonNamed(page, open));
	await page.keyboard.press('Escape');
});

Then(
	'the popup closes, focus is back on {string} and the comic still has the same panels',
	async ({ page, ctx }, name: string) => {
		const comic = comicFrom(ctx);
		await expect(addPanelDialog(page)).toBeHidden();
		await expect(buttonNamed(page, name)).toBeFocused();
		await expect(panelList(page)).toHaveCount(comic.panels.length);
		expect((await storedComic(page, comic.id)).panels.map(({ id }) => id)).toEqual(
			comic.panels.map(({ id }) => id),
		);
		expect(ctx.createPanelBodies ?? [], 'no panel was requested').toEqual([]);
	},
);

When('I press {string}', async ({ page }, name: string) => {
	// "Add page" adds the page at once; every other button this step presses opens a popup.
	if (name === m.addPage()) {
		// Fail here, clearly, when the button is missing, instead of tabbing 80 times.
		await expect(buttonNamed(page, name)).toBeVisible();
		await activate(page, buttonNamed(page, name));
		return;
	}
	await openAddPanel(page, buttonNamed(page, name));
});

Then('{string} is empty', async ({ page }, field: string) => {
	await expect(addPanelDialog(page).getByRole('textbox', { name: field })).toHaveValue('');
});

Given('I deleted all its panels', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	for (let remaining = comic.panels.length; remaining > 0; remaining--) {
		await deletePanel(page, comic.id, 1);
	}
	await expect.poll(async () => (await storedComic(page, comic.id)).panels).toEqual([]);
	await gotoHydrated(page, `/comic/${comic.id}`);
});

When(
	'I press {string} on the comic page and add it with the instruction {string}',
	async ({ page, ctx }, name: string, instruction: string) => {
		bodies(page, ctx);
		await addPanelThroughPopup(page, buttonNamed(page, name), instruction);
		await expect(page.getByRole('progressbar')).toBeHidden();
	},
);

Then('the new panel shows in the Pages card', async ({ page }) => {
	await expect(panelRows(page)).toHaveCount(1);
});

Given(
	'I made a comic with {int} panels from the article {string}',
	async ({ page, ctx }, panels: number, url: string) => {
		ctx.comic = await storedComic(page, await createComic(page, url, { panels }));
	},
);

const TOLERANCE = 1;

/** The thumbnail of each panel card, in order. */
function thumbnails(page: Page) {
	return panelList(page).getByRole('link').locator('[data-slot="aspect-ratio"]');
}

async function box(locator: Locator) {
	const found = await locator.boundingBox();
	if (!found) {
		throw new Error('element has no box');
	}
	return found;
}

Then('{string} is level with the middle of the panel images', async ({ page }, name: string) => {
	const button = await box(buttonNamed(page, name));
	const images = thumbnails(page);
	for (const image of [await box(images.nth(0)), await box(images.nth(1))]) {
		expect(
			Math.abs(button.y + button.height / 2 - (image.y + image.height / 2)),
		).toBeLessThanOrEqual(TOLERANCE);
	}
});

Then('it has as much space to the image before it as to the image after it', async ({ page }) => {
	const button = await box(buttonNamed(page, m.addPanelAfter({ number: 1 })));
	const images = thumbnails(page);
	const before = await box(images.nth(0));
	const after = await box(images.nth(1));
	const gapBefore = button.x - (before.x + before.width);
	const gapAfter = after.x - (button.x + button.width);
	expect(Math.abs(gapBefore - gapAfter)).toBeLessThanOrEqual(TOLERANCE);
});

Then(
	'{string} is level with the middle of the first panel image',
	async ({ page }, name: string) => {
		const button = await box(buttonNamed(page, name));
		const image = await box(thumbnails(page).first());
		expect(
			Math.abs(button.y + button.height / 2 - (image.y + image.height / 2)),
		).toBeLessThanOrEqual(TOLERANCE);
	},
);
