import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import {
	generatePanelImage,
	imagesFromPanel,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import { closeFailedDialog } from '../../../../../../../tests/e2e/generatingOverlay';
import { storedFileBase64 } from '../../../../../../../tests/e2e/storage';
import { speakers } from '../utils/characterReferences';
import {
	changedCharacterId,
	describe,
	expectImageSaved,
	formParts,
	makePanelImage,
	sentCharacters,
} from '../utils/characterLook';
import type { Page } from '@playwright/test';
import type { Comic } from '#lib/types/index.ts';

const panelAt = (comic: Comic, index: number) => {
	const panel = comic.panels[index];
	if (!panel) {
		throw new Error(`the comic has no panel ${index + 1}`);
	}
	return panel;
};

async function firstPanelImage(page: Page, comic: Comic, instruction?: string) {
	const { id } = panelAt(comic, 0);
	await makePanelImage(page, comic.id, id, { instruction });
	await expectImageSaved(page, comic.id, id);
}

Given('its first panel has an image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await generatePanelImage(page, comic.id, panelAt(comic, 0).id);
});

When("I make the second panel's image with a speaker's reference chosen", async ({ page, ctx }) => {
	const comic = await storedComic(page, comicFrom(ctx).id);
	const [a, b] = [panelAt(comic, 0), panelAt(comic, 1)];
	const shared = speakers(comic, a.id).find(({ id }) =>
		speakers(comic, b.id).some((speaker) => speaker.id === id),
	);
	const crop = imagesFromPanel(comic, a.id).find(({ id }) =>
		shared?.images.some((image) => image.id === id),
	);
	if (!shared || !crop) {
		throw new Error('the first two panels share no speaker with a crop');
	}
	const full = await storedFileBase64(page, crop.full.src);
	const body = await makePanelImage(page, comic.id, b.id, {
		reference: { name: shared.name, panel: 1 },
	});
	ctx.panelImageRequest = { body, reference: { characterId: shared.id, full } };
});

Then('the AI is told which character that reference shows', async ({ ctx }) => {
	const comic = comicFrom(ctx);
	const request = ctx.panelImageRequest;
	const character = comic.characters.find(({ id }) => id === request?.reference?.characterId);
	// The crop's own part of the request must say whose it is: a bare list of images doesn't.
	const part = formParts(request?.body ?? '').find(({ value }) =>
		value.includes(request?.reference?.full ?? '\u0000'),
	);
	expect(part, 'the reference is sent').toBeDefined();
	expect(
		part?.value.includes(character?.id ?? '\u0000') ||
			part?.value.includes(character?.name ?? '\u0000'),
		'the reference names its character',
	).toBe(true);
});

// The prompt is built on the server, so the browser can't read its wording. This checks what
// the browser sends for it: the request still carries the description the reference must win over.
Then(
	"it is told to take the character's hair and clothes from the reference, not from the description",
	async ({ ctx }) => {
		const request = ctx.panelImageRequest;
		const characters = sentCharacters(request?.body ?? '');
		expect(characters.map(({ id }) => id)).toContain(request?.reference?.characterId);
		const part = formParts(request?.body ?? '').find(({ value }) =>
			value.includes(request?.reference?.full ?? '\u0000'),
		);
		expect(
			part?.name,
			'the reference travels with its character, not as a bare image list',
		).not.toBe('referenceImages');
	},
);

// Registered for both keywords: "Given I made …" and "When I make …" are one action.
for (const [keyword, step] of [
	["I make the first panel's image with the instruction {string}", When],
	["I made the first panel's image with the instruction {string}", Given],
] as const) {
	step(keyword, async ({ page, ctx }, instruction: string) => {
		await firstPanelImage(page, comicFrom(ctx), instruction);
	});
}

When("I make the first panel's image without an instruction", async ({ page, ctx }) => {
	await firstPanelImage(page, comicFrom(ctx));
});

When(
	"making the first panel's image with the instruction {string} fails",
	async ({ page, ctx }, instruction: string) => {
		const comic = comicFrom(ctx);
		await makePanelImage(page, comic.id, panelAt(comic, 0).id, {
			instruction: `${instruction} mock-error:upstream`,
		});
		await closeFailedDialog(page, m.generationFailedImageTitle());
	},
);

async function secondPanelImage(page: Page, ctx: Parameters<typeof comicFrom>[0]) {
	const comic = comicFrom(ctx);
	const body = await makePanelImage(page, comic.id, panelAt(comic, 1).id, {});
	ctx.panelImageRequest = { body };
}

When("I make the second panel's image", async ({ page, ctx }) => {
	await secondPanelImage(page, ctx);
});

When("I reload the page and make the second panel's image", async ({ page, ctx }) => {
	await page.reload();
	await secondPanelImage(page, ctx);
});

Then(
	"the AI gets that character's description with red hair and a green coat",
	async ({ page, ctx }) => {
		const before = comicFrom(ctx);
		const changedId = changedCharacterId(before, await storedComic(page, before.id));
		const sent = sentCharacters(ctx.panelImageRequest?.body ?? '').find(
			({ id }) => id === changedId,
		);
		expect(sent, 'the changed character is in the request').toBeDefined();
		const description = describe(sent ?? { description: '' }).toLowerCase();
		expect(description).toContain('red hair');
		expect(description).toContain('green coat');
	},
);

Then("every character's description is the same as before", async ({ page, ctx }) => {
	const before = comicFrom(ctx);
	const after = await storedComic(page, before.id);
	expect(after.characters.map(({ id, description }) => ({ id, description }))).toEqual(
		before.characters.map(({ id, description }) => ({ id, description })),
	);
});
