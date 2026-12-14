import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { CREATE_COVER_IMAGE_ACTION } from '#lib/features/comics/contracts/createCoverImage.ts';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { photoPng } from '../../../../../../tests/e2e/photo';
import { storedComics, storedFileBase64, storedFiles } from '../../../../../../tests/e2e/storage';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';

type Ctx = Parameters<typeof comicFrom>[0];
type Variant = { src: string };
type StoredCover = { portrait?: Variant; landscape?: Variant; alt: string };

const generateButton = (page: Page) =>
	page.getByRole('button', { name: m.generateNewCover(), exact: true });
const restoreButton = (page: Page) =>
	page.getByRole('button', { name: m.restorePreviousCover(), exact: true });
const addCoverButton = (page: Page) =>
	page.getByRole('button', { name: m.addCover(), exact: true });

/** The comic as stored, unvalidated, so a field the schema doesn't know yet can still be read. */
async function rawComic(page: Page, ctx: Ctx): Promise<Record<string, unknown>> {
	const { id } = comicFrom(ctx);
	const comic = (await storedComics(page)).find((stored) => stored.id === id);
	if (!comic) {
		throw new Error('comic is not stored');
	}
	return comic;
}

async function currentCover(page: Page, ctx: Ctx): Promise<StoredCover> {
	const cover = (await rawComic(page, ctx)).cover as StoredCover | undefined;
	if (!cover) {
		throw new Error('comic has no cover');
	}
	return cover;
}

const filesOf = (cover: StoredCover) =>
	[cover.portrait?.src, cover.landscape?.src].filter((src): src is string => Boolean(src));

/** Make sure we are on the comic's page and the button is there; fail on it, not on tabbing. */
async function onComicPage(page: Page, ctx: Ctx, button: Locator) {
	if (!page.url().endsWith(`/comic/${comicFrom(ctx).id}`)) {
		await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	}
	await expect(button).toBeVisible();
}

/** Generate a new cover through the form and wait until the stored cover changed. */
async function generateNewCover(
	page: Page,
	ctx: Ctx,
	{ instructions, includeImage }: { instructions?: string; includeImage?: boolean } = {},
) {
	await onComicPage(page, ctx, generateButton(page));
	const covers = (ctx.covers ??= [await currentCover(page, ctx)]);
	const before = JSON.stringify(covers.at(-1));
	if (instructions !== undefined) {
		await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), instructions);
	}
	if (includeImage) {
		await activate(page, page.getByRole('checkbox', { name: m.includeImage() }), 'Space');
	}
	const request = page.waitForRequest(
		(candidate) =>
			candidate.method() === 'POST' && candidate.url().includes(`?/${CREATE_COVER_IMAGE_ACTION}`),
	);
	await activate(page, generateButton(page));
	ctx.coverRequest = (await request).postData() ?? '';
	await expect.poll(async () => JSON.stringify(await currentCover(page, ctx))).not.toBe(before);
	covers.push(await currentCover(page, ctx));
}

When('I generate a new cover with the instructions {string}', async ({ page, ctx }, text) => {
	await generateNewCover(page, ctx, { instructions: text });
});

When('I tick {string} and generate a new cover', async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.includeImage());
	await generateNewCover(page, ctx, { includeImage: true });
});

Given('I generated a new cover', async ({ page, ctx }) => {
	await generateNewCover(page, ctx);
});

Given('I generated a new cover twice', async ({ page, ctx }) => {
	await generateNewCover(page, ctx);
	await generateNewCover(page, ctx);
});

When('I restore the previous cover', async ({ page, ctx }) => {
	await onComicPage(page, ctx, restoreButton(page));
	await activate(page, restoreButton(page));
	await expect(restoreButton(page)).toBeHidden();
});

When('I delete the cover', async ({ page, ctx }) => {
	// "Delete Cover" is only offered for a single variant (REQ-280-1).
	const remove = page.getByRole('button', { name: m.removeLandscapeCover(), exact: true });
	await onComicPage(page, ctx, remove);
	await activate(page, remove);
	await confirmDeletion(page);
	await activate(page, page.getByRole('button', { name: m.deleteCover(), exact: true }));
	await confirmDeletion(page);
});

Then('the comic page shows the new cover in place of the old one', async ({ page, ctx }) => {
	const [old, ...made] = ctx.covers ?? [];
	const cover = await currentCover(page, ctx);
	expect(made).toHaveLength(1);
	expect(cover).not.toEqual(old);
	expect(cover.portrait).toBeDefined();
	expect(cover.landscape).toBeDefined();
	await expect(page.getByRole('img', { name: cover.alt, exact: true })).toHaveCount(2);
});

Then('my instructions {string} were sent with the request', async ({ ctx }, text: string) => {
	expect(ctx.coverRequest).toContain(text);
});

Then('the current cover was sent with the request as a reference', async ({ page, ctx }) => {
	const [old] = ctx.covers ?? [];
	const { portrait, landscape } = old as StoredCover;
	const src = (portrait ?? landscape)?.src;
	if (!src) {
		throw new Error('the cover had no file');
	}
	expect(ctx.coverRequest).toMatch(/name="includeImage"/);
	expect(ctx.coverRequest).toContain(await storedFileBase64(page, src));
});

async function expectShowsCover(page: Page, ctx: Ctx, expected: unknown) {
	await expect.poll(async () => await currentCover(page, ctx)).toEqual(expected);
	const cover = expected as StoredCover;
	await expect(page.getByRole('img', { name: cover.alt, exact: true })).toHaveCount(
		filesOf(cover).length,
	);
}

Then(
	'the comic page shows the cover it had before, with all its variants',
	async ({ page, ctx }) => {
		const before = ctx.covers?.at(-2);
		expect(filesOf(before as StoredCover)).toHaveLength(2);
		await expectShowsCover(page, ctx, before);
	},
);

Then(
	'the comic page shows the cover from the first time I generated one',
	async ({ page, ctx }) => {
		await expectShowsCover(page, ctx, ctx.covers?.[1]);
	},
);

Then('it no longer offers to restore a previous cover', async ({ page }) => {
	await expect(restoreButton(page)).toBeHidden();
});

Then('it offers to restore the previous cover', async ({ page }) => {
	await expect(restoreButton(page)).toBeVisible();
});

Then('it offers to generate a new cover', async ({ page }) => {
	await expect(generateButton(page)).toBeVisible();
});

Then("it doesn't offer to restore a previous cover", async ({ page }) => {
	await expect(restoreButton(page)).toBeHidden();
});

Then('it offers {string} and nothing to restore', async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.addCover());
	await expect(addCoverButton(page)).toBeVisible();
	await expect(restoreButton(page)).toBeHidden();
	// The kept cover's files go with the cover (REQ-025).
	const kept = filesOf(ctx.covers?.at(-2) as StoredCover);
	expect(kept.length).toBeGreaterThan(0);
	await expect
		.poll(async () => (await storedFiles(page)).filter((file) => kept.includes(file)))
		.toEqual([]);
	expect((await rawComic(page, ctx)).previousCover).toBeUndefined();
});

Then('the {string} button has keyboard focus', async ({ page }, name: string) => {
	expect(name).toBe(m.generateNewCover());
	await expect(generateButton(page)).toBeFocused();
});

Then('it offers {string} and {string}', async ({ page }, create: string, generate: string) => {
	expect(create).toBe(m.createLandscapeCover());
	expect(generate).toBe(m.generateNewCover());
	await expect(page.getByRole('button', { name: create, exact: true })).toBeVisible();
	await expect(generateButton(page)).toBeVisible();
});

When(
	'I upload a {int} by {int} PNG image as the cover',
	async ({ page, ctx }, width: number, height: number) => {
		await onComicPage(page, ctx, addCoverButton(page).or(generateButton(page)));
		const covers = (ctx.covers ??= [await currentCover(page, ctx)]);
		const before = JSON.stringify(covers.at(-1));
		await page
			.getByLabel(m.uploadCover(), { exact: true })
			.setInputFiles(await photoPng(page, { width, height }));
		await expect.poll(async () => JSON.stringify(await currentCover(page, ctx))).not.toBe(before);
		covers.push(await currentCover(page, ctx));
	},
);

Then(
	"the comic page shows my image as the portrait cover, described by the comic's title",
	async ({ page, ctx }) => {
		const cover = await currentCover(page, ctx);
		expect(cover.portrait).toBeDefined();
		expect(cover.landscape).toBeUndefined();
		expect(cover.alt).toBe(comicFrom(ctx).title);
		await expect(page.getByRole('img', { name: cover.alt, exact: true })).toHaveCount(1);
	},
);
