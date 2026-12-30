// Cancel in each removal's confirmation leaves the comic as it was (REQ-1079-3).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { coverOf } from '../../covers';
import { createComic } from '../../createdComic';
import { activate, tabTo } from '../../keyboard';
import { deletePageButton, openPageSettings } from '../../pageLayouts';
import { makeImage, openComic, openPanel, stored } from '../../panelImages';
import { storedFiles } from '../../storage';
import { makeCover } from '../../workspace/steps/cover';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

const REMOVALS = [
	'a panel',
	'an empty page',
	"a panel's image",
	"one version of a panel's image",
	"the cover's image",
] as const;
type Removal = (typeof REMOVALS)[number];
const ANY_REMOVAL = REMOVALS.join('|');

/** Makes the thing the scenario will remove, as a user would. */
async function setUp(page: Page, ctx: Ctx, removal: Removal) {
	switch (removal) {
		case 'an empty page':
			await openComic(page, ctx);
			await activate(page, page.getByRole('button', { name: m.addPage(), exact: true }));
			await expect.poll(async () => (await stored(page, ctx)).pages?.at(-1)?.slots).toEqual([null]);
			break;
		case "a panel's image":
		case "one version of a panel's image":
			await makeImage(page, ctx);
			break;
		case "the cover's image":
			if ((await stored(page, ctx)).cover === undefined) {
				await makeCover(page, ctx);
			}
			expect(await coverOf(page, ctx)).toBeDefined();
			break;
		case 'a panel':
			break;
	}
}

/** The button that asks for the removal, found after opening what it sits in. */
async function askingButton(page: Page, ctx: Ctx, removal: Removal) {
	const workspace = new WorkspacePage(page);
	switch (removal) {
		case 'a panel':
			await openPanel(page, ctx, 1);
			return workspace.inspector.getByRole('button', { name: m.deletePanel(), exact: true });
		case 'an empty page': {
			const number = (await stored(page, ctx)).pages?.length ?? 0;
			await openPageSettings(page, number);
			return deletePageButton(page, number);
		}
		case "a panel's image":
			await openPanel(page, ctx, 1);
			await workspace.openBox();
			return workspace.removeImage;
		case "one version of a panel's image":
			await openPanel(page, ctx, 1);
			await workspace.openBox();
			return workspace.removeVersion;
		case "the cover's image":
			await workspace.open(workspace.cover);
			await workspace.openBox();
			return workspace.removeImage;
	}
}

Given(
	new RegExp(`^I made a Pages comic from the article "([^"]*)" that has (${ANY_REMOVAL})$`),
	async ({ page, ctx }, url: string, removal: Removal) => {
		ctx.comicUrl = await createComic(page, { source: url, format: 'both' });
		await setUp(page, ctx, removal);
		ctx.before = await stored(page, ctx);
		ctx.filesBefore = await storedFiles(page);
	},
);

When(
	new RegExp(`^I ask to remove (${ANY_REMOVAL}) and press "Cancel"$`),
	async ({ page, ctx }, removal: Removal) => {
		await openComic(page, ctx);
		const button = await askingButton(page, ctx, removal);
		ctx.asked = button;
		await tabTo(page, button);
		await activate(page, button);
		const dialog = page.getByRole('alertdialog');
		await expect(dialog).toBeVisible();
		await activate(page, dialog.getByRole('button', { name: m.cancel(), exact: true }));
	},
);

Then(
	'the dialog closes, focus is back on the button I pressed, and the comic is as it was',
	async ({ page, ctx }) => {
		await expect(page.getByRole('alertdialog')).toHaveCount(0);
		await expect(ctx.asked!).toBeFocused();
		expect(await stored(page, ctx)).toEqual(ctx.before);
		expect(await storedFiles(page)).toEqual(ctx.filesBefore);
	},
);
