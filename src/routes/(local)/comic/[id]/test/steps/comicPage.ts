import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { storedVariants } from '#lib/types/image-variants.ts';
import { expect, type Page } from '@playwright/test';
import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { deleteCover } from '../../../../../../tests/e2e/cover';
import {
	createComicWithoutImages,
	createCompleteComic,
	deletePanel,
	storedComic,
} from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import {
	formatNamed,
	IMAGE_FORMATS,
	imageFormatGroup,
	selectedImageFormat,
	setImageFormat,
} from '../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { PanelPage } from '../../[panel]/test/utils/panelPage';
import { createViewableComic } from '../../view/test/utils/viewableComic';
import { characterSection } from '../utils/comicPage';
import {
	ANY_PANEL_META,
	appearsInLabel,
	CARD_HEADINGS,
	comicMeta,
	owningCard,
	panelMeta,
	panelsListedFor,
	panelStrip,
	precedes,
} from '../utils/overview';

/** The quoted names in a step's list: `"Cover", "Panels" and "Pages"`. */
const quoted = (list: string) => [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name);

function panelAt(comic: Comic, number: number) {
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel ${number}`);
	}
	return panel;
}

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

// REQ-010

/** The kinds of comic a user makes, as the seeded examples had them. */
const MADE: Record<string, (page: Page, url: string) => Promise<Comic>> = {
	'a complete comic': (page, url) => createCompleteComic(page, { url }),
	'a comic without a cover or panel images': async (page, url) => {
		// Both variants: the viewer's placeholder frames are then landscape-shaped (REQ-87-4).
		const comic = await createComicWithoutImages(page, { url, imageFormat: 'both' });
		// The comic page is open after making it.
		await deleteCover(page);
		await expect(page.getByRole('button', { name: m.addCover() })).toBeVisible();
		return storedComic(page, comic.id);
	},
	'a comic with a cover and an image for its first panel': (page, url) =>
		createViewableComic(page, url),
	'a comic whose panels I all deleted': async (page, url) => {
		const comic = await createViewableComic(page, url);
		for (let number = comic.panels.length; number >= 1; number--) {
			await deletePanel(page, comic.id, number);
		}
		return storedComic(page, comic.id);
	},
	'a one-panel comic': (page, url) =>
		createComicWithoutImages(page, { url, panels: 1, imageFormat: 'both' }),
};

Given(
	/^I made (a complete comic|a comic without a cover or panel images|a comic with a cover and an image for its first panel|a comic whose panels I all deleted|a one-panel comic) from the article "(.+)"$/,
	async ({ page, ctx, $testInfo }, kind: string, url: string) => {
		if (kind === 'a comic whose panels I all deleted') {
			// Deleting each panel through the UI passes the 10 s default only on an idle machine;
			// the checks stay the same, only the budget grows.
			$testInfo.setTimeout(60_000);
		}
		ctx.comic = await MADE[kind](page, url);
	},
);

Then(
	"it shows the comic's title, its cover if it has one, and every panel with its image if it has one",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await expect(h1(page)).toHaveText(comic.title);
		const cover = page.getByRole('img', { name: comic.cover?.alt });
		await expect(cover).toHaveCount(comic.cover ? storedVariants(comic.cover).length : 0);

		const cards = panelStrip(page).getByRole('listitem');
		await expect(cards).toHaveCount(comic.panels.length);
		for (const [index, panel] of comic.panels.entries()) {
			const thumbnail = cards.nth(index).getByRole('img', { name: panel.editorialTitle });
			if (!panel.image) {
				await expect(thumbnail).toHaveCount(0);
				continue;
			}
			await expect(thumbnail).toBeVisible();
			await expect
				.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.naturalWidth))
				.toBeGreaterThan(0);
		}
		if (!comic.cover && comic.panels.every(({ image }) => !image)) {
			await expect(page.getByRole('img')).toHaveCount(0);
		}
	},
);

Then(
	'each panel links to its panel page, which shows its captions and dialogue',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		for (const panel of comic.panels) {
			const link = panelStrip(page).getByRole('link', { name: panel.editorialTitle });
			await expect(link).toHaveAttribute('href', `/comic/${comic.id}/${panel.id}`);
		}
		const [first] = comic.panels;
		await activate(page, panelStrip(page).getByRole('link', { name: first.editorialTitle }));
		await expect(page).toHaveURL(new RegExp(`/comic/${comic.id}/${first.id}$`));
		for (const text of [...first.captions, ...first.dialogue.map((line) => line.text)]) {
			await expect(page.getByText(text, { exact: true })).toBeVisible();
		}
		await page.goBack();
	},
);

Then("on a wide screen the strip's hint for wide screens is shown", async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await expect(page.getByText(m.panelStripHint(), { exact: true })).toBeVisible();
	await expect(page.getByText(m.panelStripHintNarrow(), { exact: true })).toBeHidden();
});

// REQ-103-1

Then(
	'the {string} card offers {string}: {string}, {string} or {string}',
	async (
		{ page },
		card: string,
		setting: string,
		both: string,
		portrait: string,
		landscape: string,
	) => {
		const formats = [both, portrait, landscape];
		expect(card).toBe(m.comicSettings());
		expect(setting).toBe(m.imageFormat());
		expect(formats).toEqual(Object.values(IMAGE_FORMATS).map((label) => label()));
		const group = imageFormatGroup(page);
		expect(await owningCard(group)).toBe(card);
		for (const format of formats) {
			await expect(group.getByRole('radio', { name: format, exact: true })).toHaveCount(1);
		}
	},
);

When(
	'I save {string} as its image format and reload the page',
	async ({ page, ctx }, label: string) => {
		await setImageFormat(page, comicFrom(ctx).id, formatNamed(label));
		await page.reload();
	},
);

Then('its image format is {string}', async ({ page }, label: string) => {
	await expect.poll(() => selectedImageFormat(page)).toBe(label);
});

// REQ-236-1

Then(
	"the comic's title is the only level-1 heading, without a {string} prefix, and no other heading repeats it",
	async ({ page, ctx }, prefix: string) => {
		const { title } = comicFrom(ctx);
		expect(title).not.toBe('');
		await expect(h1(page)).toHaveCount(1);
		await expect(h1(page)).toHaveText(title);
		await expect(h1(page)).not.toContainText(prefix);
		await expect(page.getByRole('heading', { name: title })).toHaveCount(1);
	},
);

Then(
	"the document title is the comic's title followed by {string}",
	async ({ page, ctx }, suffix: string) => {
		await expect(page).toHaveTitle(`${comicFrom(ctx).title}${suffix}`);
	},
);

// REQ-236-2

Then(/^its cards are (.+), each an h2, in that order$/, async ({ page, ctx }, list: string) => {
	const cards = quoted(list);
	expect(CARD_HEADINGS()).toEqual(expect.arrayContaining(cards));
	expect(cards.includes(m.characters())).toBe(comicFrom(ctx).characters.length > 0);
	await expect(page.getByRole('heading', { level: 2 })).toHaveText(cards);
});

Then(
	"each character's name is an h3 in {string} and {string} an h3 in {string}",
	async ({ page, ctx }, characters: string, setting: string, settings: string) => {
		expect([characters, setting, settings]).toEqual([
			m.characters(),
			m.setting(),
			m.comicSettings(),
		]);
		const comic = comicFrom(ctx);
		// Comic settings (with Setting) comes before Characters (#473).
		await expect(page.getByRole('heading', { level: 3 })).toHaveText([
			...(comic.setting ? [setting] : []),
			...comic.characters.map(({ name }) => name),
		]);
		for (const { name } of comic.characters) {
			const heading = page.getByRole('heading', { name, level: 3, exact: true });
			expect(await owningCard(heading)).toBe(characters);
		}
		if (comic.setting) {
			const heading = page.getByRole('heading', { name: setting, level: 3, exact: true });
			expect(await owningCard(heading)).toBe(settings);
		}
	},
);

Then(
	'{string} and {string} are terms in a description list, not headings',
	async ({ page }, style: string, source: string) => {
		const names = [style, source];
		expect(names).toEqual([m.comicStyle(), m.source()]);
		for (const name of names) {
			await expect(page.getByRole('heading', { name })).toHaveCount(0);
			await expect(page.locator('dt', { hasText: name })).toHaveCount(1);
		}
	},
);

// REQ-236-3

Then(
	'its level-1 heading is {string} and the document title {string}',
	async ({ page, ctx }, heading: string, title: string) => {
		expect(comicFrom(ctx).title).toBe('');
		expect(heading).toBe(m.untitledComic());
		await expect(h1(page)).toHaveText(heading);
		await expect(page).toHaveTitle(title);
	},
);

Then('the page has no empty heading', async ({ page }) => {
	const { violations } = await analyzeSettled(page);
	expect(violations.map(({ id }) => id)).not.toContain('empty-heading');
});

// REQ-297-1

Then(
	'it says {string} under the title, before the first card',
	async ({ page, ctx }, meta: string) => {
		expect(comicMeta(comicFrom(ctx))).toBe(meta);
		// The first match: the Pages card can say "1 panel" too; `precedes` pins it under the title.
		const line = page.getByText(meta, { exact: true }).first();
		await expect(line).toBeVisible();
		expect(await precedes(h1(page), line)).toBe(true);
		expect(await precedes(line, page.getByRole('heading', { level: 2 }).first())).toBe(true);
	},
);

// REQ-297-2

/** Open the panel's page and remove captions or lines from the top, `count` times each. */
async function removeFromPanel(
	page: Page,
	comic: Comic,
	number: number,
	{ captions = 0, lines = 0 }: { captions?: number; lines?: number },
) {
	const panel = panelAt(comic, number);
	await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
	const panelPage = new PanelPage(page);
	for (let remaining = panel.captions.length; remaining > panel.captions.length - captions;) {
		await panelPage.removeCaption();
		await expect(
			page.getByRole('button', { name: m.deleteCaption({ number: remaining-- }) }),
		).toHaveCount(0);
	}
	for (let remaining = panel.dialogue.length; remaining > panel.dialogue.length - lines;) {
		await panelPage.removeDialogue();
		await expect(
			page.getByRole('button', { name: m.deleteDialogue({ number: remaining-- }) }),
		).toHaveCount(0);
	}
}

Given('I removed the first caption of panel {int}', async ({ page, ctx }, number: number) => {
	await removeFromPanel(page, comicFrom(ctx), number, { captions: 1 });
});

Given('I removed every caption and line of panel {int}', async ({ page, ctx }, number: number) => {
	const panel = panelAt(comicFrom(ctx), number);
	await removeFromPanel(page, comicFrom(ctx), number, {
		captions: panel.captions.length,
		lines: panel.dialogue.length,
	});
});

Given('I removed every line of panel {int}', async ({ page, ctx }, number: number) => {
	const lines = panelAt(comicFrom(ctx), number).dialogue.length;
	await removeFromPanel(page, comicFrom(ctx), number, { lines });
});

Then(
	'each panel card shows its number and title, and these counts:',
	async ({ page, ctx }, table: { hashes(): { panel: string; counts: string }[] }) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		const cards = panelStrip(page).getByRole('listitem');
		await expect(cards).toHaveCount(comic.panels.length);
		for (const { panel: number, counts } of table.hashes()) {
			const index = Number(number) - 1;
			const panel = panelAt(comic, index + 1);
			const card = cards.nth(index);
			expect(panelMeta(panel)).toBe(counts);
			await expect(card.getByRole('link', { name: panel.editorialTitle })).toBeVisible();
			await expect(card).toContainText(number);
			if (counts) {
				await expect(card.getByText(ANY_PANEL_META())).toHaveText(counts);
			} else {
				await expect(card.getByText(ANY_PANEL_META())).toHaveCount(0);
				await expect(card.getByText('·')).toHaveCount(0);
			}
		}
	},
);

// REQ-297-3

Then(
	'on its comic page each character says {string}, as many as its thumbnails',
	async ({ page, ctx }, appears: string) => {
		const { id } = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${id}`);
		const comic = await storedComic(page, id);
		expect(comic.characters.length).toBeGreaterThan(0);
		for (const character of comic.characters) {
			const count = panelsListedFor(comic, character.id);
			expect(appearsInLabel(count)).toBe(appears);
			const section = characterSection(page, character.name);
			await expect(section.getByText(appears, { exact: true })).toBeVisible();
			await expect(
				section
					.getByRole('list', { name: m.characterPanels({ name: character.name }) })
					.getByRole('listitem'),
			).toHaveCount(count);
		}
	},
);
