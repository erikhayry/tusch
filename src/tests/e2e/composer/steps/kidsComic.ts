// Starting a kids comic (#754).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { KIDS_COMIC, KidsComposerPage, type KidsCharacter, startKidsComic } from '../../kidsComic';
import { LibraryPage } from '../../library/pages/libraryPage';
import { storedComic, storedComics } from '../../storage';

const KIDS_STYLES = ['watercolour', 'crayon', 'pixel-art', 'anime', 'pencil-sketch', 'pop-art'];

When('I open the "Create New Comic" page and choose "Kids comic"', async ({ page }) => {
	await new KidsComposerPage(page).open();
});

Then(
	'the form asks "What\'s your comic called?", "Pick a style" and "Who is in your story?"',
	async ({ page }) => {
		const kids = new KidsComposerPage(page);
		await expect(kids.title).toBeVisible();
		await expect(kids.styleGroup).toBeVisible();
		await expect(kids.characters).toBeVisible();
		await expect(kids.character(1).name).toBeVisible();
		await expect(kids.character(1).look).toBeVisible();
	},
);

Then(
	'the styles are "Watercolour storybook", "Crayon drawing", "Pixel art", "Anime", "Pencil sketch" and "Pop art"',
	async ({ page }) => {
		const radios = new KidsComposerPage(page).styleGroup.getByRole('radio');
		await expect(radios).toHaveText(
			[
				m.styleWatercolour(),
				m.styleCrayon(),
				m.stylePixelArt(),
				m.styleAnime(),
				m.stylePencilSketch(),
				m.stylePopArt(),
			].map((name) => new RegExp(`^${name}$`)),
		);
		// Each is shown as a large example picture.
		for (const [index, style] of KIDS_STYLES.entries()) {
			await expect(radios.nth(index).locator('img')).toHaveAttribute(
				'src',
				`/styles/${style}.webp`,
			);
		}
	},
);

Then(
	'it has no URL, story, number of panels, instructions or image format field',
	async ({ page }) => {
		const { composer } = new KidsComposerPage(page);
		await expect(composer.source).toHaveCount(0);
		await expect(composer.panelCount).toHaveCount(0);
		await expect(composer.instructions).toHaveCount(0);
		await expect(composer.formatGroup).toHaveCount(0);
		await expect(composer.custom).toHaveCount(0);
	},
);

When(
	/^I start a kids comic titled "([^"]*)" in "([^"]*)" with these characters:$/,
	async ({ page, ctx }, title: string, style: string, table) => {
		const characters = table.hashes() as KidsCharacter[];
		ctx.kidsCharacters = characters;
		ctx.comicUrl = await startKidsComic(page, { title, style, characters });
	},
);

Given('I started a kids comic titled {string}', async ({ page, ctx }, title: string) => {
	ctx.comicUrl = await startKidsComic(page, {
		title,
		characters: [{ name: 'Mira', look: 'Curly red hair and a yellow raincoat' }],
	});
});

Then('its first panel opens', async ({ page, ctx }) => {
	const comic = await storedComic(page, ctx.comicUrl!);
	await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/panel/${comic.panels[0]?.id}$`));
});

Then(
	'the stored comic is a portrait kids comic with one empty panel and those characters',
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		expect(comic).toMatchObject({
			title: 'The Brave Cat',
			style: 'crayon',
			imageFormat: 'portrait',
			written: true,
			kids: true,
		});
		expect(comic.panels).toHaveLength(1);
		expect(comic.panels[0]).toMatchObject({ visualDescription: '', captions: [], dialogue: [] });
		expect(comic.characters.map(({ name, look }) => ({ name, look }))).toEqual(ctx.kidsCharacters);
	},
);

When(
	'I choose "Kids comic", add a second character and press "Start writing" with every field empty',
	async ({ page }) => {
		const kids = new KidsComposerPage(page);
		await kids.open();
		await activate(page, kids.addCharacter);
		await expect(kids.character(2).name).toBeFocused();
		await activate(page, kids.startWriting);
	},
);

Then(
	'"What\'s your comic called?" says "Give your comic a name" and has focus',
	async ({ page }) => {
		const { title } = new KidsComposerPage(page);
		await expect(title).toHaveAccessibleDescription(m.kidsTitleMissing());
		await expect(title).toBeFocused();
	},
);

Then(
	'each character\'s "Name" says "Write their name" and "What do they look like?" says "Write what they look like"',
	async ({ page }) => {
		const kids = new KidsComposerPage(page);
		for (const number of [1, 2]) {
			const row = kids.character(number);
			await expect(row.name).toHaveAccessibleDescription(m.kidsNameMissing());
			await expect(row.look).toHaveAccessibleDescription(m.kidsLookMissing());
		}
	},
);

Then('no comic is made', async ({ page }) => {
	await expect(page).toHaveURL(/\/new(\?|$)/);
	expect(await storedComics(page)).toHaveLength(0);
});

Then(
	'the tile {string} carries a {string} badge',
	async ({ page }, title: string, badge: string) => {
		const tile = new LibraryPage(page).tile(title);
		await expect(tile.getByText(badge, { exact: true })).toBeVisible();
	},
);

// REQ-792-1
When(
	`I fill in "What's your comic called?" and one character's "Name" and "What do they look like?"`,
	async ({ page }) => {
		const kids = new KidsComposerPage(page);
		const [character] = KIDS_COMIC.characters;
		await typeInto(page, kids.title, KIDS_COMIC.title);
		await typeInto(page, kids.character(1).name, character.name);
		await typeInto(page, kids.character(1).look, character.look);
	},
);
