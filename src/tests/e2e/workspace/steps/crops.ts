// The crop inspector: a stored crop opens over its panel image, with Fix crop, Undo crop fix
// and Not this character (REQ-101-1, REQ-219, REQ-228, REQ-472-2, REQ-497, REQ-647-1).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { anyActivityCard, activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { makeImage, openPanel, stored } from '../../panelImages';
import { storedFiles } from '../../storage';
import { keepKey } from '../../settings/pages/settingsPage';
import { WorkspacePage } from '../pages/workspacePage';
import { castTab } from './cast';
import { cropFrom, panelAt } from './references';

type Crop = Comic['characters'][number]['images'][number];
type Box = { x: number; y: number; width: number; height: number };

const first = (comic: Comic) => comic.characters[0]!;

/** The first character's crop of panel `number`'s image, as stored now. */
async function cropNow(page: Page, ctx: Ctx, number = 1) {
	const comic = await stored(page, ctx);
	return { comic, crop: cropFrom(comic, number, first(comic)) };
}

const thumb = (tab: ReturnType<Page['locator']>, name: string, number: number) =>
	tab.getByRole('button', { name: m.castHeadIn({ name, number }), exact: true });

const inspector = (page: Page, name: string, number: number) =>
	page.getByRole('dialog', { name: m.characterCropTitle({ name, number }), exact: true });

const card = (tab: ReturnType<Page['locator']>, name: string) =>
	tab.getByRole('listitem').filter({ has: tab.page().getByRole('heading', { name, exact: true }) });

/** Opens the comic at 1280 px on its Cast tab. */
async function openCast(page: Page, ctx: Ctx) {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, ctx.comicUrl!);
	return castTab(page);
}

/** Opens the first character's crop of panel `number` in the inspector, by keyboard. */
async function openCrop(page: Page, ctx: Ctx, number = 1) {
	const comic = await stored(page, ctx);
	const { name } = first(comic);
	const tab = await openCast(page, ctx);
	await activate(page, thumb(tab, name, number));
	const dialog = inspector(page, name, number);
	await expect(dialog).toBeVisible();
	// Focus has moved into it, so the next Tab walks its controls (#447).
	await expect(dialog.getByRole('button', { name: m.cropBox() })).toBeFocused();
	return { dialog, name, tab };
}

const button = (dialog: ReturnType<Page['locator']>, name: string) =>
	dialog.getByRole('button', { name, exact: true });

/** Presses Fix crop and waits until the fixed crop is stored and the card has gone. */
async function fix(page: Page, ctx: Ctx) {
	const { name, dialog } = await openCropIfClosed(page, ctx);
	const before = (await cropNow(page, ctx)).crop;
	await activate(page, button(dialog, m.fixCrop()));
	await expect(anyActivityCard(page, 'cropFix')).toHaveCount(0, { timeout: 30_000 });
	await expect
		.poll(async () => (await cropNow(page, ctx)).crop?.head.src)
		.not.toBe(before?.head.src);
	await expect(
		dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
	).toBeVisible();
	return (await cropNow(page, ctx)).crop!;
}

async function openCropIfClosed(page: Page, ctx: Ctx) {
	const comic = await stored(page, ctx);
	const { name } = first(comic);
	const dialog = inspector(page, name, 1);
	if (await dialog.isVisible()) {
		return { dialog, name };
	}
	return openCrop(page, ctx);
}

const filesOf = (crop?: Pick<Crop, 'head' | 'full'>) =>
	crop ? [crop.head.src, crop.full.src] : [];

/** Every image file the comic refers to. */
const referenced = (comic: Comic) =>
	new Set([
		...[comic.cover?.portrait?.src, comic.cover?.landscape?.src],
		...comic.panels.flatMap((panel) => [
			panel.image?.portrait?.src,
			panel.image?.landscape?.src,
			panel.previousImage?.image.portrait?.src,
			panel.previousImage?.image.landscape?.src,
		]),
		...comic.characters.flatMap(({ images }) =>
			images.flatMap((image) => [...filesOf(image), ...filesOf(image.previous)]),
		),
	]);

// REQ-472-2

When(
	"I open the comic page at 1280 px and activate the first character's thumbnail for panel 1",
	async ({ page, ctx }) => {
		await openCrop(page, ctx);
	},
);

Then(
	'a dialog shows the panel image with the crop marked, the full-body crop, a link to panel 1 and a "Fix crop" button',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const { name } = first(comic);
		const dialog = inspector(page, name, 1);
		await expect(
			dialog.getByRole('img', { name: m.characterPanelImageAlt({ name, number: 1 }) }),
		).toBeVisible();
		await expect(dialog.getByRole('button', { name: m.cropBox() })).toBeVisible();
		await expect(
			dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
		).toBeVisible();
		const link = dialog.getByRole('link', { name: m.goToPanel({ number: 1 }) });
		await expect(link).toHaveAttribute('href', new RegExp(panelAt(comic, 1).id));
		await expect(button(dialog, m.fixCrop())).toBeVisible();
	},
);

Then('Escape closes it and focus is back on the thumbnail', async ({ page, ctx }) => {
	const { name } = first(await stored(page, ctx));
	await page.keyboard.press('Escape');
	await expect(inspector(page, name, 1)).toHaveCount(0);
	await expect(thumb(await castTab(page), name, 1)).toBeFocused();
});

// REQ-101-1

Then('each character says "No images yet" and shows no crop', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	const tab = await openCast(page, ctx);
	for (const { name } of comic.characters) {
		await expect(card(tab, name)).toContainText(m.noImagesYet());
		await expect(card(tab, name).locator('img')).toHaveCount(0);
	}
});

When(
	/^I generate (?:an|a new) image for panel 1 and (?:open the comic page again|reload the comic page)$/,
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 1);
		await gotoHydrated(page, ctx.comicUrl!);
	},
);

Then(
	/^each character (?:shows|still shows) one head crop for panel 1(?:, named after the character and the panel, at its own size)?$/,
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const tab = await openCast(page, ctx);
		for (const character of comic.characters) {
			const control = thumb(tab, character.name, 1);
			await expect(control).toHaveCount(1);
			const crop = cropFrom(comic, 1, character)!;
			const image = control.locator('img');
			await expect(image).toHaveAttribute('width', String(crop.head.width));
			await expect(image).toHaveAttribute('height', String(crop.head.height));
		}
	},
);

Then(
	"activating the first character's head crop shows its full-body crop in a dialog",
	async ({ page, ctx }) => {
		const { dialog, name } = await openCrop(page, ctx);
		const full = dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) });
		await expect(full).toBeVisible();
		expect(await full.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
		await page.keyboard.press('Escape');
	},
);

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
		const tab = await castTab(page);
		await expect(thumb(tab, first(comic).name, 1)).toHaveCount(1);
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

// REQ-497

When('I press "Not this character" and then "Cancel"', async ({ page, ctx }) => {
	const { dialog } = await openCropIfClosed(page, ctx);
	await activate(page, button(dialog, m.notThisCharacter()));
	const confirm = page.getByRole('alertdialog');
	await expect(confirm).toBeVisible();
	await activate(page, confirm.getByRole('button', { name: m.cancel(), exact: true }));
	await expect(confirm).toHaveCount(0);
});

Then(
	'the dialog still shows the crop and the card still says "Appears in 2 panels"',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const { name } = first(comic);
		const dialog = inspector(page, name, 1);
		await expect(
			dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
		).toBeVisible();
		expect(cropFrom(comic, 1, first(comic))).toBeDefined();
		await page.keyboard.press('Escape');
		await expect(card(await castTab(page), name)).toContainText(m.appearsInMany({ count: '2' }));
	},
);

When(
	`I say the first character's crop in panel 1 is not them and confirm with "Not this character"`,
	async ({ page, ctx }) => {
		const { dialog } = await openCrop(page, ctx);
		await activate(page, button(dialog, m.notThisCharacter()));
		const confirm = page.getByRole('alertdialog');
		await expect(confirm).toBeVisible();
		await activate(page, confirm.getByRole('button', { name: m.notThisCharacter(), exact: true }));
		await expect(confirm).toHaveCount(0);
		await expect(dialog).toHaveCount(0);
	},
);

/** The first character's card says it is in panel 2 only, with that one thumbnail. */
async function expectOnlyPanel2(page: Page, ctx: Ctx) {
	const { name } = first(await stored(page, ctx));
	const tab = await castTab(page);
	await expect(card(tab, name)).toContainText(m.appearsInOne());
	await expect(card(tab, name).getByRole('list').getByRole('listitem')).toHaveCount(1);
	await expect(thumb(tab, name, 2)).toBeVisible();
}

Then(
	`the dialog closes and the character's card says "Appears in 1 panel" with only the thumbnail for panel 2`,
	async ({ page, ctx }) => {
		const { name } = first(await stored(page, ctx));
		await expect(inspector(page, name, 1)).toHaveCount(0);
		// Its thumbnail is gone, so focus goes to the character's name, never to the page.
		await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
		await expectOnlyPanel2(page, ctx);
	},
);

Then('the change is still there after I reload the page', async ({ page, ctx }) => {
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expectOnlyPanel2(page, ctx);
});

Then(`the character's card says "No images yet"`, async ({ page, ctx }) => {
	const { name } = first(await stored(page, ctx));
	await expect(card(await castTab(page), name)).toContainText(m.noImagesYet());
});

Then("the character's lines in that panel show no head image", async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	const lines = new WorkspacePage(page).inspector
		.getByRole('listitem')
		.filter({ hasText: first(comic).name });
	await expect(lines.first()).toBeVisible();
	await expect(lines.locator('img')).toHaveCount(0);
});
