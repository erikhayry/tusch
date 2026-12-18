// A comic v1 saved opens, reads and exports in v2 (REQ-663-1).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Locator } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { ReaderPage } from '../../reader/pages/readerPage';
import { storeComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

const FIXTURES = path.resolve(import.meta.dirname, '../../../fixtures');
// A real picture, so each image can load: v1 saved what the AI drew.
const PICTURE = readFileSync(
	path.resolve(import.meta.dirname, '../../../../../static/examples/simple/a1-portrait.png'),
);

/**
 * The comic from v1's complete snapshot fixture, its images stored as v1 stored them: each
 * a file at the OPFS root under a name of its own. The fixture's sources are placeholders
 * (a folder path no OPFS name can hold), so each gets a file name, as v1 gave every image.
 */
function v1Comic(title: string) {
	const { comics } = JSON.parse(readFileSync(path.join(FIXTURES, 'comics-db-v2.json'), 'utf8')) as {
		comics: { id: string; title: string }[];
	};
	const comic = comics.find((each) => each.title === title);
	if (!comic) {
		throw new Error(`No comic "${title}" in comics-db-v2.json`);
	}
	const names = new Map<string, string>();
	const renamed = JSON.parse(
		JSON.stringify(comic).replace(/"src":"([^"]+)"/g, (_, src: string) => {
			let name = names.get(src);
			if (!name) {
				name = `${crypto.randomUUID()}.png`;
				names.set(src, name);
			}
			return `"src":"${name}"`;
		}),
	) as { id: string };
	return { comic: renamed, files: [...names.values()] };
}

/** Each image in `scope` has loaded its file. */
async function expectLoaded(images: Locator) {
	for (const image of await images.all()) {
		await expect
			.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
			.toBeGreaterThan(0);
	}
}

Given(
	'my browser stores the comic {string} as v1 saved it, with its image files',
	async ({ page, ctx }, title: string) => {
		const { comic, files } = v1Comic(title);
		await gotoHydrated(page, '/');
		await page.evaluate(
			async ({ names, base64 }) => {
				const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
				const root = await navigator.storage.getDirectory();
				for (const name of names) {
					const writable = await (
						await root.getFileHandle(name, { create: true })
					).createWritable();
					await writable.write(bytes);
					await writable.close();
				}
			},
			{ names: files, base64: PICTURE.toString('base64') },
		);
		await storeComics(page, [comic]);
		ctx.comicUrl = `/comic/${comic.id}`;
		ctx.originalTitle = title;
	},
);

When('I open it from my library', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, page.getByRole('main').locator(`a[href="${ctx.comicUrl}"]`).first());
	await expect(page).toHaveURL(new RegExp(`${ctx.comicUrl}$`));
});

Then(
	'its comic page shows its title, its cover and its {int} panels',
	async ({ page, ctx }, panels: number) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toHaveText(ctx.originalTitle!);
		await expect(workspace.panels).toHaveCount(panels);
		const cover = workspace.stage.getByRole('img').first();
		await expect(cover).toBeVisible();
		await expectLoaded(workspace.stage.getByRole('img'));
	},
);

When('I read it in the viewer', async ({ page, ctx }) => {
	await new ReaderPage(page, ctx.comicUrl!).goto();
});

Then(
	// The third panel sits on a page's side, which the viewer leaves out (REQ-593).
	'the viewer shows its cover and the {int} panels on its pages, each image loaded',
	async ({ page, ctx }, panels: number) => {
		const reader = new ReaderPage(page, ctx.comicUrl!);
		await expect(reader.title).toHaveText(ctx.originalTitle!);
		await expect(reader.coverImage).toBeVisible();
		await expect(reader.panelHeadings).toHaveCount(panels);
		await expectLoaded(reader.images);
	},
);
