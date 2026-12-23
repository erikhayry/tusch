// Character references in the Redraw box: what they offer and what the AI gets (REQ-100, REQ-323-4,
// REQ-354-4, REQ-412-1, REQ-439).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { makeImage, openPanel, stored } from '../../panelImages';
import { control } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';
import {
	chip,
	chooseReference,
	expectOnlyReference,
	menuItems,
	menuOf,
	openDrawer,
	openMenu,
	panelLabel,
	pick,
	placed,
	references,
	send,
	sent,
	silentIn,
	speakerOf,
	speaks,
} from '../references';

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
