// Fix crop, its undo and the crop's marks on the panel image (REQ-219, REQ-228, REQ-647-1).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { makeImage, openPanel, stored } from '../../panelImages';
import { storedFiles } from '../../storage';
import { keepKey } from '../../settings/pages/settingsPage';
import { showCharacter } from './cast';
import { panelAt } from '../references';
import {
	type Box,
	type Crop,
	button,
	cropNow,
	filesOf,
	first,
	fix,
	openCrop,
	openCropIfClosed,
	referenced,
	thumb,
} from '../crops';

// REQ-219-1

When("I open the first character's crop for panel 1", async ({ page, ctx }) => {
	ctx.before = (await cropNow(page, ctx)).crop;
	await openCrop(page, ctx);
});

Then('it offers "Fix crop" and no "Undo crop fix"', async ({ page, ctx }) => {
	const { dialog } = await openCropIfClosed(page, ctx);
	await expect(button(dialog, m.fixCrop())).toBeVisible();
	await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
});

When('I fix the crop', async ({ page, ctx }) => {
	await fix(page, ctx);
});

Then(
	'both stored crops are new files with new sizes, and the card still has one thumbnail for panel 1',
	async ({ page, ctx }) => {
		const before = ctx.before as Crop;
		const { crop, comic } = await cropNow(page, ctx);
		expect(crop!.head.src).not.toBe(before.head.src);
		expect(crop!.full.src).not.toBe(before.full.src);
		expect([crop!.head.width, crop!.head.height]).not.toEqual([
			before.head.width,
			before.head.height,
		]);
		expect([crop!.full.width, crop!.full.height]).not.toEqual([
			before.full.width,
			before.full.height,
		]);
		const files = await storedFiles(page);
		expect(files).toEqual(expect.arrayContaining(filesOf(crop)));
		await page.keyboard.press('Escape');
		const { name } = first(comic);
		await expect(thumb(await showCharacter(page, name), name, 1)).toHaveCount(1);
	},
);

Then(
	"the panel page shows the fixed head next to that character's lines",
	async ({ page, ctx }) => {
		const { crop, comic } = await cropNow(page, ctx);
		const workspace = await openPanel(page, ctx, 1);
		const line = workspace.inspector
			.getByRole('listitem')
			.filter({ hasText: first(comic).name })
			.first();
		const head = line.locator('img');
		await expect(head).toBeVisible();
		await expect(head).toHaveAttribute('width', String(crop!.head.width));
	},
);

// REQ-219-2, REQ-228-1

Given(
	/^I fixed the first character's crop for panel 1( twice)?$/,
	async ({ page, ctx }, twice: string | null) => {
		const once = await fix(page, ctx);
		// What the first fix made, for the checks after a second (REQ-219-2, REQ-228-1).
		ctx.before = once;
		if (twice) {
			await fix(page, ctx);
		}
	},
);

When(
	/^I reload the comic page and (undo the crop fix|fix the crop again)$/,
	async ({ page, ctx }, action: string) => {
		const { dialog } = await openCrop(page, ctx);
		if (action === 'undo the crop fix') {
			await activate(page, button(dialog, m.undoCropFix()));
			await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
		} else {
			await fix(page, ctx);
		}
	},
);

Then('the crops of the first fix are back, with no previous version', async ({ page, ctx }) => {
	const { crop } = await cropNow(page, ctx);
	expect(filesOf(crop)).toEqual(filesOf(ctx.before as Crop));
	expect(crop?.previous).toBeUndefined();
});

Then('"Undo crop fix" is gone and focus is on "Fix crop"', async ({ page, ctx }) => {
	const { dialog } = await openCropIfClosed(page, ctx);
	await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
	await expect(button(dialog, m.fixCrop())).toBeFocused();
});

Then('both stored crops are smaller than after the first fix', async ({ page, ctx }) => {
	const { crop } = await cropNow(page, ctx);
	const once = ctx.before as Crop;
	expect(crop!.head.width).toBeLessThan(once.head.width);
	expect(crop!.head.height).toBeLessThan(once.head.height);
	expect(crop!.full.width).toBeLessThan(once.full.width);
	expect(crop!.full.height).toBeLessThan(once.full.height);
});

// REQ-219-3

When(
	/^I (fix the first character's crop and undo the fix|fix the first character's crop twice|fix the first character's crop and delete panel 1|replace panel 1's image, fix the first character's crop and restore the previous image)$/,
	async ({ page, ctx }, action: string) => {
		const original = (await cropNow(page, ctx)).crop!;
		if (action.startsWith('replace')) {
			await makeImage(page, ctx, 1);
		}
		const fixed = await fix(page, ctx);
		// The files each named step leaves behind, by name.
		ctx.before = {
			original: filesOf(original),
			fixed: filesOf(fixed),
			previous: filesOf(fixed.previous),
		};
		const { dialog } = await openCropIfClosed(page, ctx);
		if (action.endsWith('undo the fix')) {
			await activate(page, button(dialog, m.undoCropFix()));
			await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
		} else if (action.endsWith('twice')) {
			await fix(page, ctx);
		} else if (action.endsWith('delete panel 1')) {
			await page.keyboard.press('Escape');
			const workspace = await openPanel(page, ctx, 1);
			await activate(
				page,
				workspace.inspector.getByRole('button', { name: m.deletePanel(), exact: true }),
			);
			await activate(
				page,
				page.getByRole('alertdialog').getByRole('button', { name: m.deletePanel(), exact: true }),
			);
			await expect(page.getByRole('alertdialog')).toHaveCount(0);
		} else {
			await page.keyboard.press('Escape');
			const workspace = await openPanel(page, ctx, 1);
			await workspace.openBox();
			await activate(page, workspace.restore);
			await expect(workspace.restore).toHaveCount(0);
		}
	},
);

Then(
	/^(the fixed crop's files|the original crop's files|the fixed crop's files and its previous) are gone from storage, and the crops in use are kept$/,
	async ({ page, ctx }, files: string) => {
		const named = ctx.before as { original: string[]; fixed: string[]; previous: string[] };
		const gone =
			files === "the original crop's files"
				? named.original
				: files === "the fixed crop's files"
					? named.fixed
					: [...named.fixed, ...named.previous];
		expect(gone.length).toBeGreaterThan(0);
		await expect
			.poll(async () => (await storedFiles(page)).filter((file) => gone.includes(file)))
			.toEqual([]);
		const comic = await stored(page, ctx);
		const inUse = [...referenced(comic)].filter((file) => file !== undefined);
		const kept = await storedFiles(page);
		expect(inUse.filter((file) => !kept.includes(file) && !file.startsWith('/'))).toEqual([]);
		expect(kept.filter((file) => !inUse.includes(file))).toEqual([]);
	},
);

// REQ-219-4

When(
	"I fix the first character's crop for panel {int} and the AI fails with {string}",
	async ({ page, ctx }, number: number, marker: string) => {
		// The marker sits in the saved key, as a user's bad key would: the crop request has no
		// user text.
		await keepKey(page.context(), `sk-${marker}`);
		ctx.before = (await cropNow(page, ctx, number)).crop;
		const { dialog } = await openCrop(page, ctx, number);
		await activate(page, button(dialog, m.fixCrop()));
	},
);

Then(
	/^I see (".+"|an error, never raw JSON), both crops are unchanged and no "(.+)" is offered$/,
	async ({ page, ctx }, error: string, undo: string) => {
		expect(m.undoCropFix()).toBe(undo);
		const failed = activityCard(page, 'cropFix', 'failed');
		await expect(failed).toBeVisible({ timeout: 30_000 });
		if (error.startsWith('"')) {
			await expect(failed).toContainText(error.slice(1, -1));
		} else {
			await expect(failed).not.toContainText('{');
			await expect(failed).not.toContainText('"code"');
		}
		expect((await cropNow(page, ctx)).crop).toEqual(ctx.before);
		await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
		const { dialog } = await openCropIfClosed(page, ctx);
		await expect(button(dialog, m.fixCrop())).toBeVisible();
		await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
	},
);

// REQ-228-2

/** Where a box sits on its picture, as the marks are placed: shares of its size. */
const placedAt = (box: Box, width: number, height: number) =>
	[
		`inset-inline-start: ${(box.x / width) * 100}%`,
		`inset-block-start: ${(box.y / height) * 100}%`,
		`inline-size: ${(box.width / width) * 100}%`,
		`block-size: ${(box.height / height) * 100}%`,
	].join('; ');

async function expectMarks(page: Page, ctx: Ctx, boxes: { head: Box; full: Box }) {
	const comic = await stored(page, ctx);
	const source = panelAt(comic, 1).image!.portrait!;
	const { dialog } = await openCropIfClosed(page, ctx);
	await expect(dialog.getByRole('button', { name: m.cropBox() })).toHaveAttribute(
		'style',
		placedAt(boxes.head, source.width, source.height),
	);
	await expect(dialog.locator('span[aria-hidden="true"][style]')).toHaveAttribute(
		'style',
		placedAt(boxes.full, source.width, source.height),
	);
}

When(
	"I fix the first character's crop for panel 1 and reload the comic page",
	async ({ page, ctx }) => {
		const { comic } = await cropNow(page, ctx);
		const placed = panelAt(comic, 1).image!.portrait!.characters!.find(
			({ id }) => id === first(comic).id,
		)!;
		ctx.before = { head: placed.head, full: placed.full };
		await fix(page, ctx);
		await page.reload();
		await openCrop(page, ctx);
	},
);

Then(
	'the marks on the panel image in its dialog are where the fixed crops were cut',
	async ({ page, ctx }) => {
		const { crop } = await cropNow(page, ctx);
		expect(crop?.boxes).toBeDefined();
		await expectMarks(page, ctx, crop!.boxes!);
	},
);

When('I undo the crop fix', async ({ page, ctx }) => {
	const { dialog } = await openCropIfClosed(page, ctx);
	await activate(page, button(dialog, m.undoCropFix()));
	await expect(button(dialog, m.undoCropFix())).toHaveCount(0);
});

Then('the marks are back where they were before the fix', async ({ page, ctx }) => {
	await expectMarks(page, ctx, ctx.before as { head: Box; full: Box });
});

// REQ-647-1

When(
	'I move its head box right and make it taller with the arrow keys, then save the crop',
	async ({ page, ctx }) => {
		const { comic } = await cropNow(page, ctx);
		const placed = panelAt(comic, 1).image!.portrait!.characters!.find(
			({ id }) => id === first(comic).id,
		)!;
		ctx.before = { crop: (await cropNow(page, ctx)).crop, head: placed.head };
		const { dialog } = await openCropIfClosed(page, ctx);
		const box = dialog.getByRole('button', { name: m.cropBox() });
		await expect(box).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Shift+ArrowDown');
		await activate(page, button(dialog, m.saveCrop()));
		await expect(button(dialog, m.saveCrop())).toHaveCount(0);
	},
);

Then(
	'the head crop is cut at the moved box, and "Undo crop fix" brings back the one before',
	async ({ page, ctx }) => {
		const { crop: before, head } = ctx.before as { crop: Crop; head: Box };
		await expect
			.poll(async () => (await cropNow(page, ctx)).crop?.boxes?.head)
			.toEqual({
				x: head.x + 20,
				y: head.y,
				width: head.width,
				height: head.height + 10,
			});
		const { crop } = await cropNow(page, ctx);
		expect(crop!.head.src).not.toBe(before.head.src);
		expect(crop!.head.height).toBe(head.height + 10);
		const { dialog } = await openCropIfClosed(page, ctx);
		await activate(page, button(dialog, m.undoCropFix()));
		await expect
			.poll(async () => filesOf((await cropNow(page, ctx)).crop))
			.toEqual(filesOf(before));
	},
);
