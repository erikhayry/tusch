// Character references in the Redraw box: a chip per character, each a menu of its crops
// from other panels (REQ-100, REQ-323-4, REQ-354-4, REQ-411, REQ-412-1, REQ-439).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabToward } from '../../keyboard';
import { makeImage, openPanel, panelFiles, stored } from '../../panelImages';
import { control } from '../../requests';
import { storedFileBase64, storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';
import { castTab, showCharacter } from './cast';

type Character = Comic['characters'][number];

// The comic as the steps read it

export const panelAt = (comic: Comic, number: number) => comic.panels[number - 1]!;

const speaks = (comic: Comic, number: number, character: Character) =>
	panelAt(comic, number).dialogue.some(({ characterId }) => characterId === character.id);

const placed = (comic: Comic, number: number, character: Character) => {
	const image = panelAt(comic, number).image;
	return (image?.portrait ?? image?.landscape)?.characters?.some(({ id }) => id === character.id);
};

/** A character's crop of panel `number`'s current image. */
export const cropFrom = (comic: Comic, number: number, character: Character) => {
	const panel = panelAt(comic, number);
	return character.images.find((image) =>
		panel.imageCropIds ? panel.imageCropIds.includes(image.id) : image.panelId === panel.id,
	);
};

/** The first character, in the comic's order, who speaks in every one of `numbers`. */
const speakerOf = (comic: Comic, ...numbers: number[]) =>
	comic.characters.find((character) =>
		numbers.every((number) => speaks(comic, number, character)),
	)!;

/** The first character panel `number`'s image places who doesn't speak in it. */
const silentIn = (comic: Comic, number: number) =>
	comic.characters.find(
		(character) => placed(comic, number, character) && !speaks(comic, number, character),
	)!;

/** Every image file the comic refers to: cover, panel images and crops, with their previous. */
const referencedFiles = (comic: Comic) => {
	const variants = (image?: Comic['cover']) =>
		[image?.portrait?.src, image?.landscape?.src].filter((src) => src !== undefined);
	return new Set([
		...variants(comic.cover),
		...comic.panels.flatMap((panel) => [
			...variants(panel.image),
			...variants(panel.previousImage?.image),
		]),
		...comic.characters.flatMap(({ images }) =>
			images.flatMap(({ head, full, previous }) => [
				head.src,
				full.src,
				...(previous ? [previous.head.src, previous.full.src] : []),
			]),
		),
	]);
};

// The drawer and its chips

const references = (page: Page) =>
	new WorkspacePage(page).stage.getByRole('group', { name: m.characterReferences(), exact: true });

const chip = (page: Page, name: string) =>
	references(page).getByRole('button').filter({ hasText: name });

const menuItems = (page: Page) => page.getByRole('menuitemradio');

/** Opens the Redraw box on the panel shown, unless it is open. */
export async function openDrawer(page: Page) {
	const workspace = new WorkspacePage(page);
	if (!(await workspace.send.isVisible())) {
		await activate(page, workspace.generate);
	}
	await expect(workspace.send).toBeVisible();
	return workspace;
}

/** Opens a chip's menu with Enter; the arrows then move through its crops. */
async function openMenu(page: Page, name: string) {
	// The chips sit above the drawer's controls: back up to them, as a keyboard user does.
	await tabToward(page, chip(page, name));
	await page.keyboard.press('Enter');
	await expect(menuItems(page).first()).toBeVisible();
}

/** The labels a chip's menu offers, read with the menu open, then closed with Escape. */
export async function menuOf(page: Page, name: string) {
	await openMenu(page, name);
	const labels = (await menuItems(page).allTextContents()).map((label) => label.trim());
	await page.keyboard.press('Escape');
	await expect(menuItems(page)).toHaveCount(0);
	await expect(chip(page, name)).toBeFocused();
	return labels;
}

/** Picks `label` in a chip's menu: the arrows move to it, and Enter picks it. */
async function pick(page: Page, name: string, label: string) {
	await openMenu(page, name);
	const target = menuItems(page).filter({ hasText: label });
	for (
		let step = 0;
		step < 10 && (await target.getAttribute('data-highlighted')) === null;
		step++
	) {
		await page.keyboard.press('ArrowDown');
	}
	await expect(target).toHaveAttribute('data-highlighted');
	await page.keyboard.press('Enter');
	await expect(menuItems(page)).toHaveCount(0);
}

const panelLabel = (number: number) => m.panelNumber({ number });

/** Chooses a character's crop from panel `number` and keeps its full-body crop's bytes. */
async function chooseReference(page: Page, ctx: Ctx, character: Character, number: number) {
	const comic = await stored(page, ctx);
	const crop = cropFrom(comic, number, character)!;
	await pick(page, character.name, panelLabel(number));
	await expect(chip(page, character.name)).toContainText(panelLabel(number));
	ctx.reference = {
		characterId: character.id,
		name: character.name,
		full: await storedFileBase64(page, crop.full.src),
	};
}

/** Sends the open drawer's request and waits until panel `number` has its new image. */
async function send(page: Page, ctx: Ctx, number: number) {
	ctx.requests ??= await control(page, 'panelImage');
	ctx.card = 'panel';
	const before = await panelFiles(page, ctx, number - 1);
	const workspace = await openDrawer(page);
	await activate(page, workspace.send);
	await expect(workspace.image).toBeVisible({ timeout: 30_000 });
	await expect.poll(() => panelFiles(page, ctx, number - 1)).not.toEqual(before);
}

/** The image request the browser sent. */
async function sent(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		characterReferences?: { characterId: string; characterName: string; image: string }[];
		characters: { id: string }[];
		image?: string;
		includeImage?: boolean;
		photoIds?: string[];
	};
}

/** The request sent exactly the chosen reference: its character's full-body crop. */
async function expectOnlyReference(ctx: Ctx) {
	const { characterReferences = [] } = await sent(ctx);
	expect(characterReferences).toHaveLength(1);
	const [reference] = characterReferences;
	expect(reference?.characterId).toBe(ctx.reference!.characterId);
	expect(reference?.image.split(',')[1]).toBe(ctx.reference!.full);
}

// Setting up

Given(
	/^(?:I generated images for panels 1 and 2|its first and second panels have an image)$/,
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 1);
		await makeImage(page, ctx, 2);
	},
);

Given(
	/^(?:its first panel has an image|only its first panel has an image|I generated a new image for panel 1)$/,
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 1);
	},
);

Given('I removed the image of panel 1', async ({ page, ctx }) => {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.removeWholeImage();
});

// REQ-100-1, REQ-323-4, REQ-439

When(/^I open panel (\d+) and open (?:Draw|Redraw)$/, async ({ page, ctx }, number: string) => {
	await openPanel(page, ctx, Number(number));
	await openDrawer(page);
});

When('I open the panel that was panel 2 and open Draw', async ({ page, ctx }) => {
	const was = ctx.comic!.panels[1]!.id;
	const now = (await stored(page, ctx)).panels.findIndex(({ id }) => id === was);
	expect(now).toBeGreaterThanOrEqual(0);
	await openPanel(page, ctx, now + 1);
	await expect(page).toHaveURL(new RegExp(was));
	await openDrawer(page);
});

Then('it offers no character references', async ({ page }) => {
	await expect(new WorkspacePage(page).send).toBeVisible();
	await expect(references(page)).toHaveCount(0);
});

/** A chip that is off, whose menu offers "No reference" and the crops of panels `numbers`. */
async function expectChip(page: Page, name: string, numbers: number[], off = true) {
	await expect(chip(page, name)).toHaveCount(1);
	if (off) {
		await expect(chip(page, name)).toContainText(m.noReference());
	}
	expect(await menuOf(page, name)).toEqual([m.noReference(), ...numbers.map(panelLabel)]);
	await openMenu(page, name);
	for (const number of numbers) {
		await expect(
			menuItems(page)
				.filter({ hasText: panelLabel(number) })
				.locator('img'),
		).toBeVisible();
	}
	await page.keyboard.press('Escape');
}

Then(
	'a character who speaks in panel 2 has a reference chip, off, whose menu offers its head crop from panel 1',
	async ({ page, ctx }) => {
		await expectChip(page, speakerOf(await stored(page, ctx), 2).name, [1]);
	},
);

Then(
	'the character who speaks in panels 1, 2 and 3 has one reference chip, off, whose menu offers its crops from panels 1 and 2',
	async ({ page, ctx }) => {
		await expectChip(page, speakerOf(await stored(page, ctx), 1, 2, 3).name, [1, 2]);
	},
);

Then(
	'choosing one of those crops shows it on the chip, and choosing "No reference" turns the chip off again',
	async ({ page, ctx }) => {
		const { name } = speakerOf(await stored(page, ctx), 1, 2, 3);
		await pick(page, name, panelLabel(1));
		await expect(chip(page, name)).toContainText(panelLabel(1));
		await expect(chip(page, name).locator('img')).toBeVisible();
		await pick(page, name, m.noReference());
		await expect(chip(page, name)).toContainText(m.noReference());
		await expect(chip(page, name).locator('img')).toHaveCount(0);
	},
);

Then(
	"adding the image with one of that character's crops chosen sends only that reference",
	async ({ page, ctx }) => {
		const character = speakerOf(await stored(page, ctx), 1, 2, 3);
		await chooseReference(page, ctx, character, 2);
		await send(page, ctx, 3);
		await expectOnlyReference(ctx);
	},
);

Then(
	"a character who is in its image but doesn't speak in it has a reference chip, whose menu offers its crop from panel 1",
	async ({ page, ctx }) => {
		await expectChip(page, silentIn(await stored(page, ctx), 2).name, [1], false);
	},
);

Then(
	"the reference chips follow the order of the comic's characters, whether or not they speak",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const shown = comic.characters.filter(
			(character) => speaks(comic, 2, character) || placed(comic, 2, character),
		);
		// Both kinds are there, so the order is not just the speakers'.
		expect(shown.some((character) => !speaks(comic, 2, character))).toBe(true);
		const chips = references(page).getByRole('button');
		await expect(chips).toHaveCount(shown.length);
		for (const [index, character] of shown.entries()) {
			await expect(chips.nth(index)).toContainText(character.name);
		}
	},
);

Then(
	"a character who doesn't speak in panel 2 is not offered as a reference",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const silent = comic.characters.find((character) => !speaks(comic, 2, character))!;
		await openDrawer(page);
		await expect(references(page)).toBeVisible();
		await expect(chip(page, silent.name)).toHaveCount(0);
	},
);

// REQ-100-2, REQ-439-2, REQ-412-1

When(
	/^I add panel 2's image with (a shared speaker's reference from panel 1 chosen|no reference chosen)$/,
	async ({ page, ctx }, choice: string) => {
		ctx.requests = await control(page, 'panelImage');
		await openPanel(page, ctx, 2);
		await openDrawer(page);
		if (choice !== 'no reference chosen') {
			await chooseReference(page, ctx, speakerOf(await stored(page, ctx), 1, 2), 1);
		}
		await send(page, ctx, 2);
	},
);

When(
	"I replace panel 2's image, keeping Redraw current on, with a shared speaker's reference from panel 1",
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 2);
		ctx.panelBefore = (await stored(page, ctx)).panels[1];
		ctx.requests = await control(page, 'panelImage');
		const workspace = await openDrawer(page);
		// "Redraw current" starts on for a panel with an image (#802).
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
		await chooseReference(page, ctx, speakerOf(await stored(page, ctx), 1, 2), 1);
		await send(page, ctx, 2);
	},
);

Then(
	/^the AI gets that character's full-body crop and no other crop, and the image is saved$/,
	async ({ page, ctx }) => {
		await expectOnlyReference(ctx);
		expect((await stored(page, ctx)).panels[1]?.image).toBeDefined();
	},
);

Then('the AI gets no character crop, and the image is saved', async ({ page, ctx }) => {
	expect((await sent(ctx)).characterReferences).toBeUndefined();
	expect((await stored(page, ctx)).panels[1]?.image).toBeDefined();
});

Then(
	"the AI gets the current image and that character's full-body crop, and the image is new",
	async ({ page, ctx }) => {
		const body = await sent(ctx);
		expect(body.includeImage).toBe(true);
		expect(body.image).toMatch(/^data:image\//);
		await expectOnlyReference(ctx);
		const now = (await stored(page, ctx)).panels[1]?.image;
		expect(now?.portrait?.src ?? now?.landscape?.src).not.toBe(
			ctx.panelBefore?.image?.portrait?.src ?? ctx.panelBefore?.image?.landscape?.src,
		);
	},
);

When(
	"I make a new image for panel 2 with a silent character's reference from panel 1 chosen",
	async ({ page, ctx }) => {
		ctx.requests = await control(page, 'panelImage');
		await openPanel(page, ctx, 2);
		await openDrawer(page);
		await chooseReference(page, ctx, silentIn(await stored(page, ctx), 2), 1);
		await send(page, ctx, 2);
	},
);

When("I make the second panel's image with a speaker's reference chosen", async ({ page, ctx }) => {
	ctx.requests = await control(page, 'panelImage');
	await openPanel(page, ctx, 2);
	await openDrawer(page);
	await chooseReference(page, ctx, speakerOf(await stored(page, ctx), 1, 2), 1);
	await send(page, ctx, 2);
});

Then("the AI gets that character's image from panel 1", async ({ ctx }) => {
	await expectOnlyReference(ctx);
});

Then(/^(?:the AI|it) is told which character that reference shows$/, async ({ ctx }) => {
	const [reference] = (await sent(ctx)).characterReferences ?? [];
	// The reference names its character: a bare list of images doesn't say whose each is.
	expect(reference?.characterId).toBe(ctx.reference!.characterId);
	expect(reference?.characterName).toBe(ctx.reference!.name);
});

// The prompt is built on the server, so the browser can't read its wording: the request still
// carries the description the reference wins over, and the reference travels with its character.
Then(
	"it is told to take the character's hair and clothes from the reference, not from the description",
	async ({ ctx }) => {
		const body = await sent(ctx);
		expect(body.characters.map(({ id }) => id)).toContain(ctx.reference!.characterId);
		await expectOnlyReference(ctx);
	},
);

// REQ-354-4

When('I keep Redraw current on', async ({ page }) => {
	const workspace = await openDrawer(page);
	// "Redraw current" starts on for a panel with an image (#802).
	await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
});

When('I pick a character from the other panel', async ({ page, ctx }) => {
	await openDrawer(page);
	await chooseReference(page, ctx, speakerOf(await stored(page, ctx), 1, 2), 1);
});

When('I generate a new image', async ({ page, ctx }) => {
	await send(page, ctx, 2);
});

Then('the request has the photo, the current image and the character', async ({ ctx }) => {
	const body = await sent(ctx);
	// The photo went ahead in a request of its own (REQ-551); the image request points to it.
	expect(body.photoIds).toHaveLength(1);
	expect(body.includeImage).toBe(true);
	expect(body.image).toMatch(/^data:image\//);
	await expectOnlyReference(ctx);
});

// REQ-411

Then(
	'panel 2 no longer offers any character from panel 1 as a reference image',
	async ({ page, ctx }) => {
		await openPanel(page, ctx, 2);
		await openDrawer(page);
		// Panel 1 was the only panel with crops, so no character has one to offer.
		await expect(references(page)).toHaveCount(0);
	},
);

Then(
	'panel 3 still offers the characters from panel 2 as reference images',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await openPanel(page, ctx, 3);
		await openDrawer(page);
		const offered = comic.characters.filter(
			(character) => speaks(comic, 3, character) && cropFrom(comic, 2, character),
		);
		expect(offered.length).toBeGreaterThan(0);
		for (const { name } of offered) {
			expect(await menuOf(page, name)).toEqual([m.noReference(), panelLabel(2)]);
		}
	},
);

/** Opens the comic's Cast tab. */
async function cast(page: Page, ctx: Ctx) {
	await gotoHydrated(page, ctx.comicUrl!);
	await castTab(page);
}

const castThumb = (tab: Locator, name: string, number: number) =>
	tab.getByRole('button', { name: m.castHeadIn({ name, number }), exact: true });

Then(
	'the characters on the comic page no longer show images from panel 1',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await cast(page, ctx);
		for (const { name } of comic.characters) {
			const tab = await showCharacter(page, name);
			await expect(card(tab, name)).toBeVisible();
			await expect(castThumb(tab, name, 1)).toHaveCount(0);
			await expect(
				tab.getByRole('link', { name: m.castPreviewIn({ name, number: 1 }), exact: true }),
			).toHaveCount(0);
		}
	},
);

Then(
	'the characters on the comic page still show their images from panel 2',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await cast(page, ctx);
		for (const { name } of comic.characters) {
			await expect(castThumb(await showCharacter(page, name), name, 2)).toBeVisible();
		}
	},
);

const card = (tab: Locator, name: string) => tab.getByRole('heading', { name, exact: true });

Then('the characters themselves are still in the comic', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	expect(comic.characters.length).toBeGreaterThan(0);
	for (const character of comic.characters) {
		expect(cropFrom(comic, 2, character)).toBeDefined();
	}
});

/** No crop of panel 1 is kept, and every file in this browser is one the comic refers to. */
async function expectNoCropsOfPanel1(page: Page, ctx: Ctx) {
	const comic = await stored(page, ctx);
	const panelId = panelAt(comic, 1).id;
	expect(
		comic.characters.flatMap(({ images }) => images.filter((image) => image.panelId === panelId)),
	).toEqual([]);
	const referenced = referencedFiles(comic);
	expect((await storedFiles(page)).filter((file) => !referenced.has(file))).toEqual([]);
}

Then(
	/^(?:those character images are no longer saved in this browser|no character images from either image of panel 1 are saved in this browser)$/,
	async ({ page, ctx }) => {
		await expectNoCropsOfPanel1(page, ctx);
	},
);

// REQ-497-5

Then(
	"the first character's reference chip offers the crop from panel 2 but not panel 1",
	async ({ page, ctx }) => {
		const [first] = (await stored(page, ctx)).characters;
		expect(await menuOf(page, first!.name)).toEqual([m.noReference(), panelLabel(2)]);
	},
);
