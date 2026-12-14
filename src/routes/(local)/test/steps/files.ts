import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { boxOf } from '../../comic/[id]/view/test/utils/boxes';
import { placeholderFrames } from '../../comic/[id]/view/test/utils/placeholderFrames';
import { ViewPage } from '../../comic/[id]/view/test/utils/viewPage';
import {
	createViewableComic,
	removeStoredFile,
} from '../../comic/[id]/view/test/utils/viewableComic';
import {
	chooseReference,
	gotoPanel,
	speakers,
} from '../../comic/[id]/[panel]/test/utils/characterReferences';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../tests/e2e/bdd';
import { confirmDeletion } from '../../../../tests/e2e/confirm';
import { deleteCover } from '../../../../tests/e2e/cover';
import { storedComic } from '../../../../tests/e2e/createdComic';
import { EXAMPLE_KEPT, seedComics } from '../../../../tests/e2e/examples';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../tests/e2e/storage';
import { LandingPage } from '../utils/landingPage';

const MISSING_IMAGE = '/missing-image.svg';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The files of a stored image: one per variant. */
const filesOf = (image?: { portrait?: { src: string }; landscape?: { src: string } }) =>
	[image?.portrait?.src, image?.landscape?.src].filter((src): src is string => Boolean(src));

async function panelFiles(page: Page, comicId: string, index = 0) {
	return filesOf((await storedComic(page, comicId)).panels[index]?.image);
}

/** Every image panel 1 has had in this scenario, as the files of each. */
const shown = (ctx: Ctx): string[][] => {
	ctx.imageFiles ??= [];
	return ctx.imageFiles;
};

/** Press "Generate new image" on panel 1's page and record the new image's files. */
async function replacePanel1(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	const before = await panelFiles(page, comic.id);
	if (shown(ctx).length === 0) {
		shown(ctx).push(before);
	}
	await gotoPanel(page, comic.id, comic.panels[0]?.id ?? '');
	await activate(page, button(page, m.generateNewImage()));
	await expect.poll(() => panelFiles(page, comic.id)).not.toEqual(before);
	shown(ctx).push(await panelFiles(page, comic.id));
}

/** Fail the generation's second file write, after its first image file was written. */
async function failSecondWrite(page: Page) {
	await page.evaluate(() => {
		let writes = 0;
		const original = FileSystemFileHandle.prototype.createWritable;
		FileSystemFileHandle.prototype.createWritable = function (...args) {
			writes += 1;
			if (writes === 2) {
				return Promise.reject(new Error('Simulated disk failure'));
			}
			return original.apply(this, args);
		};
	});
}

/** On panel 2's page, press one crop of a character who speaks in panels 1 and 2. */
async function pressSharedReference(page: Page, comic: Comic) {
	const [a, b] = comic.panels;
	const shared = speakers(comic, a?.id ?? '').find(({ id }) =>
		speakers(comic, b?.id ?? '').some((speaker) => speaker.id === id),
	);
	if (!shared) {
		throw new Error('the mock comic needs a character who speaks in panels 1 and 2');
	}
	await chooseReference(page, shared.name, 1);
}

When(
	/^(I generate a new image for panel 1 twice|I replace panel 1's image and (?:remove both its variants|delete panel 1|delete the comic)|I delete the comic's cover|panel 2's image fails after its first file is written|the AI fails panel 2's image while I use a character reference)$/,
	async ({ page, ctx }, action: string) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		ctx.comic = comic;
		ctx.filesBefore = await storedFiles(page);
		if (action === 'I generate a new image for panel 1 twice') {
			await replacePanel1(page, ctx);
			await replacePanel1(page, ctx);
		} else if (action.startsWith("I replace panel 1's image")) {
			await replacePanel1(page, ctx);
			if (action.endsWith('remove both its variants')) {
				// Two variants: only each variant has a remove button (REQ-279-2).
				await activate(page, button(page, m.removeLandscapeImage()));
				await confirmDeletion(page);
				await activate(page, button(page, m.removeImage()));
				await confirmDeletion(page);
				await expect(button(page, m.addImage())).toBeVisible();
			} else if (action.endsWith('delete panel 1')) {
				await gotoHydrated(page, `/comic/${comic.id}`);
				await activate(page, button(page, m.deletePanel({ number: 1 })));
				await confirmDeletion(page);
			} else {
				await gotoHydrated(page, '/');
				await activate(page, button(page, m.deleteComic({ title: comic.title })));
				await confirmDeletion(page);
			}
		} else if (action === "I delete the comic's cover") {
			ctx.coverFiles = filesOf(comic.cover);
			expect(ctx.coverFiles).not.toEqual([]);
			await gotoHydrated(page, `/comic/${comic.id}`);
			await deleteCover(page);
		} else {
			await gotoPanel(page, comic.id, comic.panels[1]?.id ?? '');
			if (action.startsWith('the AI fails')) {
				await pressSharedReference(page, comic);
				await typeInto(
					page,
					page.getByRole('textbox', { name: m.instructions() }),
					'mock-error:upstream',
				);
				await activate(page, button(page, m.addImage()));
				await expect(
					page.getByRole('dialog', { name: m.generationFailedImageTitle() }),
				).toBeVisible();
				await activate(page, button(page, m.closeDialog()));
			} else {
				await failSecondWrite(page);
				await activate(page, button(page, m.addImage()));
				await expect(page.getByTestId('error-test-id')).toContainText('Simulated disk failure');
			}
			await expect(button(page, m.addImage())).toBeVisible();
		}
	},
);

/** The files still stored, once every deletion the page started has finished. */
async function expectGone(page: Page, files: string[]) {
	expect(files).not.toEqual([]);
	await expect
		.poll(async () => {
			const stored = await storedFiles(page);
			return files.filter((file) => stored.includes(file));
		})
		.toEqual([]);
}

Then(
	"the first image's files are deleted, and the next two images' files are kept",
	async ({ page, ctx }) => {
		const [first, second, third] = shown(ctx);
		await expectGone(page, first ?? []);
		// The previous image is kept, so it can be restored (REQ-048).
		expect(await storedFiles(page)).toEqual(
			expect.arrayContaining([...(second ?? []), ...(third ?? [])]),
		);
	},
);

Then('the files of both images are deleted', async ({ page, ctx }) => {
	const [first, second] = shown(ctx);
	expect(first?.length && second?.length).toBeTruthy();
	await expectGone(page, [...(first ?? []), ...(second ?? [])]);
});

Then("the cover's files are deleted, and panel 1's are kept", async ({ page, ctx }) => {
	await expectGone(page, ctx.coverFiles ?? []);
	const panel1 = filesOf(comicFrom(ctx).panels[0]?.image);
	expect(panel1).not.toEqual([]);
	expect(await storedFiles(page)).toEqual(expect.arrayContaining(panel1));
});

Then('no file is added, and nothing stored changes', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	expect(await storedComic(page, comic.id)).toEqual(comic);
	await expect.poll(() => storedFiles(page)).toEqual(ctx.filesBefore);
});

// REQ-036

Given('I made a comic whose image files the browser lost', async ({ page, ctx }) => {
	const comic = await createViewableComic(page);
	ctx.comic = comic;
	const files = [...filesOf(comic.cover), ...filesOf(comic.panels[0]?.image)];
	expect(files.length).toBeGreaterThanOrEqual(3);
	for (const file of files) {
		await removeStoredFile(page, file);
	}
});

Given('my browser stores an example comic from an earlier visit', async ({ page, ctx }) => {
	await seedComics(page, [EXAMPLE_KEPT]);
	ctx.comic = EXAMPLE_KEPT;
});

Then(
	'its image shows the missing-image placeholder, drawn darker in the dark colour scheme',
	async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		const placeholder = page.locator(`img[src="${MISSING_IMAGE}"]`).first();
		await expect(placeholder).toBeVisible();
		await expect(placeholder).toHaveJSProperty('complete', true);
		const light = await placeholder.screenshot();
		await page.emulateMedia({ colorScheme: 'dark' });
		await expect
			.poll(async () => (await placeholder.screenshot()).equals(light), { timeout: 5000 })
			.toBe(false);
	},
);

Then("the comic's card shows the missing-image placeholder", async ({ page, ctx }) => {
	const card = new LandingPage(page).card(comicFrom(ctx).title);
	await expect(card.locator('img')).toHaveAttribute('src', MISSING_IMAGE);
});

Then(
	'the cover and panel 1 show the missing-image placeholder, not an empty frame',
	async ({ page, ctx }) => {
		const view = new ViewPage(page, comicFrom(ctx).id);
		await expect(view.images).toHaveCount(2);
		for (const image of await view.images.all()) {
			await expect(image).toHaveAttribute('src', MISSING_IMAGE);
		}
		// A missing file is not a missing image: no coloured frame replaces the placeholder.
		const main = await boxOf(view.main);
		expect(await placeholderFrames(view.panelSection(1), main.width * 0.9)).toEqual([]);
	},
);

Then("its image is the example's bundled image", async ({ page }) => {
	const src = EXAMPLE_KEPT.panels[0]?.image?.portrait?.src;
	expect(src).toBeTruthy();
	await expect(page.locator(`img[src="${src}"]`).first()).toBeVisible();
});
