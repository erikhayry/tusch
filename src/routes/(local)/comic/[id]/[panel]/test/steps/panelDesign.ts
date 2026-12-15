import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../../tests/e2e/bdd';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import {
	panelImages,
	variantCaption,
	variantSwitch,
} from '../../../../../../../tests/e2e/imageFormat';
import { pageCount } from '../../../../../../../tests/e2e/pages';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../../tests/e2e/storage';
import {
	chooseReference,
	cropBytes,
	gotoPanel,
	referenceOption,
	referenceOptions,
	submitAndCaptureBody,
} from '../utils/characterReferences';

const breadcrumb = (page: Page) =>
	page.getByRole('navigation', { name: m.breadcrumb(), exact: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

// REQ-323-1

Then(
	/^the breadcrumb links "(.+)" and "(.+)", then shows "(.+)" as the current page, and there is no "(.+)" link$/,
	async ({ page, ctx }, comics: string, title: string, current: string, back: string) => {
		const comic = comicFrom(ctx);
		expect([comics, current, back]).toEqual([m.comics(), m.panel({ number: 2 }), m.backToComic()]);
		expect(title).toBe(comic.title || m.untitledComic());
		const nav = breadcrumb(page);
		await expect(nav).toBeVisible();
		// The current crumb is shadcn-svelte's BreadcrumbPage, a disabled link with no href (#453).
		await expect(nav.locator('a[href]')).toHaveText([comics, title]);
		await expect(nav.getByRole('link', { name: comics, exact: true })).toHaveAttribute('href', '/');
		await expect(nav.getByRole('link', { name: title, exact: true })).toHaveAttribute(
			'href',
			`/comic/${comic.id}`,
		);
		const currentCrumb = nav.locator('[aria-current="page"]');
		await expect(currentCrumb).toHaveCount(1);
		await expect(currentCrumb).toHaveText(current);
		expect(await currentCrumb.evaluate((el) => el.closest('a'))).toBeNull();
		await expect(page.getByRole('link', { name: back, exact: true })).toBeHidden();
	},
);

Then(
	'the top bar has a {string} arrow link and a {string} link named {string}, and there is no breadcrumb',
	async ({ page, ctx }, back: string, readText: string, readName: string) => {
		expect([back, readText, readName]).toEqual([m.backToComic(), m.read(), m.readThisComic()]);
		const height = page.viewportSize()?.height ?? 0;
		await expect(breadcrumb(page)).toBeHidden();
		const backLink = page.getByRole('link', { name: back, exact: true });
		await expect(backLink).toBeVisible();
		await expect(backLink).toHaveAttribute('href', `/comic/${comicFrom(ctx).id}`);
		await expect(backLink.locator('svg[aria-hidden="true"]')).not.toHaveCount(0);
		const read = page.getByRole('link', { name: readName, exact: true });
		await expect(read).toBeVisible();
		await expect(read).toHaveText(readText);
		// A compact bar at the top, not text links at the end of the page.
		for (const link of [backLink, read]) {
			expect((await boxOf(link)).y).toBeLessThan(height / 4);
		}
	},
);

// REQ-323-2

const ADD_PANEL = /^Add panel/i;

Then(
	"the page's only add-panel buttons are plus icons in the panel list, one before panel 1 and one after each panel, each named by a tooltip",
	async ({ page, ctx }) => {
		const { panels } = comicFrom(ctx);
		const list = page.getByRole('list', { name: m.panels() });
		const names = [
			m.addPanelBefore({ number: 1 }),
			...panels.map((_, index) => m.addPanelAfter({ number: index + 1 })),
		];
		await expect(page.getByRole('button', { name: ADD_PANEL })).toHaveCount(names.length);
		await expect(list.getByRole('button', { name: ADD_PANEL })).toHaveCount(names.length);
		for (const name of names) {
			const plus = list.getByRole('button', { name, exact: true });
			await expect(plus).toHaveCount(1);
			// A plus icon (lucide, #451) with no text: the name says which place it adds to.
			await expect(plus).toHaveText('');
			await expect(plus.locator('svg[aria-hidden="true"]')).toHaveCount(1);
			// The library's Tooltip shows the name on hover and focus, not a title attribute (#455).
			await expect(plus).not.toHaveAttribute('title');
		}
	},
);

Then('it has no {string} button', async ({ page }, name: string) => {
	expect(name).toBe(m.addPanel());
	// The comic page has no panel list any more: its Pages card shows the first page's layout once the panels are there.
	await expect(pageCount(page).first()).toBeVisible();
	await expect(button(page, name)).toHaveCount(0);
	await expect(page.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);
});

// REQ-323-3

Then(
	"the headings {string}, {string}, {string} and {string} come in that order, with the scene's time of day, season and year under {string}",
	async (
		{ page },
		scene: string,
		generate: string,
		captions: string,
		dialogue: string,
		factsUnder: string,
	) => {
		expect(factsUnder).toBe(scene);
		expect([scene, generate, captions, dialogue]).toEqual([
			m.scene(),
			m.generateImage(),
			m.captions(),
			m.dialogues(),
		]);
		const ys: number[] = [];
		for (const name of [scene, generate, captions, dialogue]) {
			await expect(heading(page, name)).toHaveCount(1);
			ys.push((await boxOf(heading(page, name))).y);
		}
		expect(ys).toEqual([...ys].sort((a, b) => a - b));
		for (const label of [m.timeOfDay(), m.season(), m.year()]) {
			const y = (await boxOf(page.getByText(label).first())).y;
			expect(y).toBeGreaterThan(ys[0] ?? Infinity);
			expect(y).toBeLessThan(ys[1] ?? -Infinity);
		}
	},
);

Then(
	/^both images show (side by side|stacked), each with its caption and Remove button, and there is no Portrait\/Landscape switch$/,
	async ({ page }, layout: string) => {
		const images = panelImages(page);
		await expect(images).toHaveCount(2);
		for (const variant of ['portrait', 'landscape'] as const) {
			await expect(variantCaption(page, variant)).toBeVisible();
			await expect(variantSwitch(page, variant)).toHaveCount(0);
		}
		await expect(button(page, m.removePortraitImage())).toBeVisible();
		await expect(button(page, m.removeLandscapeImage())).toBeVisible();
		const [a, b] = [await boxOf(images.nth(0)), await boxOf(images.nth(1))];
		if (layout === 'side by side') {
			expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
			expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
			// About 3:4 widths: the portrait image is the narrower one.
			const ratio = Math.min(a.width, b.width) / Math.max(a.width, b.width);
			expect(ratio).toBeGreaterThan(0.6);
			expect(ratio).toBeLessThan(0.9);
		} else {
			expect(a.y + a.height).toBeLessThanOrEqual(b.y + 1);
		}
	},
);

// REQ-323-4

/** The character who speaks in panels 1, 2 and 3, and so has a crop from 1 and from 2. */
async function sharedSpeaker(page: Page, comic: Comic) {
	const stored = await storedComic(page, comic.id);
	const speaksIn = (index: number) =>
		stored.panels[index]?.dialogue.map(({ characterId }) => characterId) ?? [];
	const character = stored.characters.find(({ id }) =>
		[0, 1, 2].every((index) => speaksIn(index).includes(id)),
	);
	if (!character) {
		throw new Error('the mock comic needs a character who speaks in panels 1, 2 and 3');
	}
	return { stored, character };
}

Then(
	'the character who speaks in panels 1, 2 and 3 has two 44 by 44 px reference toggles in a row that scrolls sideways',
	async ({ page, ctx }) => {
		const { character } = await sharedSpeaker(page, comicFrom(ctx));
		const options = referenceOptions(page, character.name);
		await expect(options).toHaveCount(2);
		for (const option of await options.all()) {
			await expect(option).toHaveAttribute('aria-pressed', 'false');
			const box = await boxOf(option);
			expect(box.width).toBeCloseTo(44, 0);
			expect(box.height).toBeCloseTo(44, 0);
		}
		const scrolls = await options.first().evaluate((el) => {
			for (let node = el.parentElement; node; node = node.parentElement) {
				const { overflowX } = getComputedStyle(node);
				if (overflowX === 'auto' || overflowX === 'scroll') {
					return true;
				}
			}
			return false;
		});
		expect(scrolls).toBe(true);
	},
);

Then(
	"pressing one of that character's toggles releases the other, pressing it again releases it, and {string} shows while one is pressed",
	async ({ page, ctx }, selected: string) => {
		expect(selected).toBe(m.referencesSelected({ count: 1 }));
		const { character } = await sharedSpeaker(page, comicFrom(ctx));
		const count = page.getByText(selected, { exact: true });
		const first = referenceOption(page, character.name, 1);
		const second = referenceOption(page, character.name, 2);
		await expect(count).toHaveCount(0);

		await chooseReference(page, character.name, 1);
		await expect(second).toHaveAttribute('aria-pressed', 'false');
		await expect(count).toBeVisible();

		await chooseReference(page, character.name, 2);
		await expect(first).toHaveAttribute('aria-pressed', 'false');
		await expect(count).toBeVisible();

		await chooseReference(page, character.name, 2, false);
		await expect(first).toHaveAttribute('aria-pressed', 'false');
		await expect(count).toHaveCount(0);
	},
);

Then(
	"adding the image with one of that character's toggles pressed sends only that reference",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const { stored, character } = await sharedSpeaker(page, comic);
		const crop = character.images.find(({ panelId }) => panelId === stored.panels[0]?.id);
		if (!crop) {
			throw new Error('the mock comic needs a crop of the character from panel 1');
		}
		const bytes = await cropBytes(page, crop);
		await chooseReference(page, character.name, 1);
		const body = await submitAndCaptureBody(page, button(page, m.addImage()));
		expect(body.split(bytes.full).length - 1).toBe(1);
		await expect(panelImages(page).first()).toBeVisible();
		await expect
			.poll(async () => (await storedComic(page, comic.id)).panels[2]?.image)
			.toBeDefined();
	},
);

// REQ-323-5

When(
	'I delete panel {int} with the button below the cards on its page',
	async ({ page, ctx }, number: number) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		ctx.comic = comic;
		const panel = comic.panels[number - 1];
		if (!panel) {
			throw new Error(`comic ${comic.id} has no panel ${number}`);
		}
		ctx.filesBefore = [panel.image?.portrait?.src, panel.image?.landscape?.src].filter(
			(src): src is string => Boolean(src),
		);
		expect(ctx.filesBefore).not.toEqual([]);
		await gotoPanel(page, comic.id, panel.id);
		const remove = button(page, m.deletePanel({ number }));
		await expect(remove).toBeVisible();
		// Below the cards: after the Dialogue heading.
		expect((await boxOf(remove)).y).toBeGreaterThan((await boxOf(heading(page, m.dialogues()))).y);
		await activate(page, remove);
		await confirmDeletion(page);
	},
);

Then(
	/^(panel 1|the new first panel|the comic page) opens, and the comic no longer has that panel or its image files$/,
	async ({ page, ctx }, opens: string) => {
		const before = comicFrom(ctx);
		const after = (number: number) => before.panels[number]?.id;
		const url =
			opens === 'the comic page'
				? `/comic/${before.id}`
				: `/comic/${before.id}/${opens === 'panel 1' ? after(0) : after(1)}`;
		await expect(page).toHaveURL(url);
		const remaining = (await storedComic(page, before.id)).panels.map(({ id }) => id);
		expect(remaining).toHaveLength(before.panels.length - 1);
		const deleted = before.panels.find(({ id }) => !remaining.includes(id));
		expect(deleted).toBeDefined();
		await expect
			.poll(async () => {
				const files = await storedFiles(page);
				return (ctx.filesBefore ?? []).filter((file) => files.includes(file));
			})
			.toEqual([]);
	},
);

// REQ-323-6

Then(
	'every visible button and link outside the site header is at least {int} px tall, and the dialogue avatars are {int} px',
	async ({ page }, minimum: number, size: number) => {
		const avatars = page.getByRole('list', { name: m.dialogues() }).getByRole('img');
		await expect(avatars.first()).toBeVisible();
		const small = await page.evaluate(
			(least) =>
				[...document.querySelectorAll('a[href], button')]
					// The site header (REQ-294-1) is not part of the panel editor.
					.filter((el) => !el.closest('header.header'))
					// A checkbox or radio is reached through its label too, which is the target
					// (shadcn-svelte draws a 16 px box with a larger hit area, #451).
					.filter((el) => !el.matches('[role="checkbox"], [role="radio"]'))
					.map((el) => ({ el, rect: el.getBoundingClientRect() }))
					.filter(({ el, rect }) => {
						const { visibility } = getComputedStyle(el);
						return visibility !== 'hidden' && rect.width > 1 && rect.height > 1;
					})
					.filter(({ rect }) => rect.height < least - 0.5)
					.map(
						({ el, rect }) =>
							`${el.tagName} "${el.getAttribute('aria-label') ?? el.textContent?.trim()}" ${rect.height}px`,
					),
			minimum,
		);
		expect(small).toEqual([]);
		const all = await avatars.all();
		expect(all.length).toBeGreaterThan(0);
		for (const avatar of all) {
			const box = await boxOf(avatar);
			expect(box.width).toBeCloseTo(size, 0);
			expect(box.height).toBeCloseTo(size, 0);
		}
	},
);

// REQ-018

Then(
	"every character who speaks in panel 1 has a head and a full-body crop from it, and each line shows its speaker's head, also after a reload",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const panelId = comic.panels[0]?.id;
		const lines = comic.panels[0]?.dialogue ?? [];
		expect(lines.length).toBeGreaterThan(0);
		await expect
			.poll(async () => {
				const stored = await storedComic(page, comic.id);
				return [...new Set(lines.map(({ characterId }) => characterId))].every((id) =>
					stored.characters
						.find((character) => character.id === id)
						?.images.some((image) => image.panelId === panelId && image.head.src && image.full.src),
				);
			})
			.toBe(true);
		const heads = page.getByRole('list', { name: m.dialogues() }).getByRole('img');
		for (const reload of [false, true]) {
			if (reload) {
				await page.reload();
			}
			await expect(heads).toHaveCount(lines.length);
			// Each head is a crop that loaded, not a broken image.
			for (const head of await heads.all()) {
				await expect
					.poll(() => head.evaluate((img) => (img as HTMLImageElement).naturalWidth))
					.toBeGreaterThan(0);
			}
		}
	},
);
