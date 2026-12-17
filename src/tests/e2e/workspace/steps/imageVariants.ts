// A panel image's portrait and landscape variants on the stage (REQ-018, REQ-103-2 to
// REQ-103-4, REQ-279-1 to REQ-279-3).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageVariant } from '#lib/types/comic.ts';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { makeImage, openPanel, startImage, stored, VARIANT_TABS } from '../../panelImages';
import { control } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

const VARIANTS: ReadonlyArray<ImageVariant> = ['portrait', 'landscape'];
const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';
const variantNamed = (name: string) => name.toLowerCase() as ImageVariant;

const panel1 = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).panels[0];

/** The files of panel 1's character crops. */
const cropFiles = (comic: Comic) => {
	const ids = new Set(comic.panels[0]?.imageCropIds ?? []);
	return comic.characters.flatMap(({ images }) =>
		images.filter(({ id }) => ids.has(id)).flatMap(({ head, full }) => [head.src, full.src]),
	);
};

/** Keeps the comic and the stored files as they are, for the steps that compare. */
async function remember(page: Page, ctx: Ctx) {
	ctx.before = await stored(page, ctx);
	ctx.panelBefore = (ctx.before as Comic).panels[0];
	ctx.filesBefore = await storedFiles(page);
}

/** Every line of panel 1's dialogue shows its speaker's head, and it has loaded. */
async function expectHeads(page: Page) {
	const workspace = new WorkspacePage(page);
	const lines = workspace.inspector.getByRole('list').last().getByRole('listitem');
	await expect(lines.first()).toBeVisible();
	for (const line of await lines.all()) {
		// Its alt text is empty, since the name follows: it is no `img` role to look for.
		const head = line.locator('img');
		await expect(head).toBeVisible();
		expect(await head.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	}
}

Given("I created the first panel's image", async ({ page, ctx }) => {
	await makeImage(page, ctx);
});

// REQ-018, REQ-103-2

Then(
	/^panel 1 has (a landscape and a portrait image|only a portrait image|only a landscape image), with head crops next to its lines$/,
	async ({ page, ctx }, images: string) => {
		const image = (await panel1(page, ctx))?.image;
		expect(Boolean(image?.portrait)).toBe(images.includes('portrait'));
		expect(Boolean(image?.landscape)).toBe(images.includes('landscape'));
		await expectHeads(page);
	},
);

Then(
	"every character who speaks in panel 1 has a head and a full-body crop from it, and each line shows its speaker's head, also after a reload",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const panel = comic.panels[0];
		const files = await storedFiles(page);
		const speakers = new Set(panel?.dialogue.map(({ characterId }) => characterId));
		expect(speakers.size).toBeGreaterThan(0);
		for (const id of speakers) {
			const crop = comic.characters
				.find((character) => character.id === id)
				?.images.find((image) => image.panelId === panel?.id);
			expect(files).toContain(crop?.head.src);
			expect(files).toContain(crop?.full.src);
		}
		await expectHeads(page);
		await gotoHydrated(page, page.url());
		await expectHeads(page);
	},
);

// REQ-103-3

const MARKERS: Record<string, string> = {
	'the landscape image': 'mock-error:no-landscape',
	'the portrait image': 'mock-error:no-portrait',
	'every image': 'mock-error:no-image',
};

When(
	/^I open panel 1 and add its image while (the landscape image|the portrait image|every image) fails$/,
	async ({ page, ctx }, failing: string) => {
		const marker = MARKERS[failing] ?? '';
		if (failing === 'every image') {
			await startImage(page, ctx, {}, 1, marker);
			await expect(activityCard(page, 'panel', 'failed')).toBeVisible({ timeout: 30_000 });
			return;
		}
		await makeImage(page, ctx, 1, marker);
	},
);

Then(
	/^only the (portrait|landscape) image is saved, also after a reload, and the error says the (portrait|landscape) image failed$/,
	async ({ page, ctx }, kept: ImageVariant, failed: ImageVariant) => {
		const note = failed === 'portrait' ? m.portraitImageFailed() : m.landscapeImageFailed();
		const workspace = new WorkspacePage(page);
		await expect(workspace.stage.getByRole('status').filter({ hasText: note })).toBeVisible();
		const check = async () => {
			const image = (await panel1(page, ctx))?.image;
			expect(image?.[kept]).toBeDefined();
			expect(image?.[failed]).toBeUndefined();
		};
		await check();
		await gotoHydrated(page, page.url());
		await check();
		// The missing variant is offered on its own tab.
		await workspace.pickVariant(VARIANT_TABS[failed]());
		await expect(workspace.createVariant).toBeVisible();
	},
);

Then('the generation fails and nothing is saved', async ({ page, ctx }) => {
	await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
	expect(await panel1(page, ctx)).toEqual(ctx.panelBefore);
});

// REQ-103-4

Then(
	'the stage has the tabs {string} and {string}',
	async ({ page }, first: string, second: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.variantTabs).toHaveText([first, second]);
		for (const name of [first, second]) {
			await workspace.pickVariant(name);
			await expect(workspace.image).toBeVisible();
		}
	},
);

Then(
	/^the stage shows the (portrait|landscape) image, with no variant tabs$/,
	async ({ page }, variant: ImageVariant) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.image).toBeVisible();
		await expect(workspace.variantTabs).toHaveCount(0);
		const [width, height] = await Promise.all(
			['width', 'height'].map(async (name) => Number(await workspace.image.getAttribute(name))),
		);
		expect((width ?? 0) > (height ?? 0)).toBe(variant === 'landscape');
	},
);

// REQ-279-1

When(
	/^I open panel 1 ?(, choose the "(?:Portrait|Landscape)" tab and create the (?:portrait|landscape) image(?:, which fails)?|and look at both tabs|and look at the stage)$/,
	async ({ page, ctx }, action: string) => {
		const tab = /"(Portrait|Landscape)"/.exec(action)?.[1];
		const fails = action.endsWith(', which fails');
		await remember(page, ctx);
		const workspace = await openPanel(page, ctx, 1);
		if (tab === undefined) {
			if (action.includes('both tabs')) {
				for (const variant of VARIANTS) {
					await workspace.pickVariant(VARIANT_TABS[variant]());
					await expect(workspace.createVariant).toHaveCount(0);
				}
			}
			return;
		}
		const variant = variantNamed(tab);
		await workspace.pickVariant(tab);
		ctx.requests = await control(page, 'panelImage', fails ? { failFirst: 1 } : {});
		ctx.card = 'panel';
		await workspace.startVariant(variant);
		if (fails) {
			await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
			return;
		}
		await expect.poll(async () => (await panel1(page, ctx))?.image?.[variant]).toBeDefined();
	},
);

Then(
	/^both images show, and the (portrait|landscape) image is the same file as before$/,
	async ({ page, ctx }, kept: ImageVariant) => {
		const image = (await panel1(page, ctx))?.image;
		expect(image?.[kept]?.src).toBe(ctx.panelBefore?.image?.[kept]?.src);
		expect(image?.[other(kept)]).toBeDefined();
		const workspace = new WorkspacePage(page);
		for (const variant of VARIANTS) {
			await workspace.pickVariant(VARIANT_TABS[variant]());
			await expect(workspace.image).toBeVisible();
		}
	},
);

Then(
	'the generation fails, and the panel image and its files are unchanged',
	async ({ page, ctx }) => {
		await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
		expect(await panel1(page, ctx)).toEqual(ctx.panelBefore);
		expect((await storedFiles(page)).sort()).toEqual([...(ctx.filesBefore ?? [])].sort());
	},
);

Then('no "Create … image" button is offered', async ({ page }) => {
	await expect(new WorkspacePage(page).createVariant).toHaveCount(0);
});

// REQ-279-2

When(
	'I open panel 1, choose the {string} tab and press "Remove this version"',
	async ({ page, ctx }, tab: string) => {
		await remember(page, ctx);
		const workspace = await openPanel(page, ctx, 1);
		await workspace.pickVariant(tab);
		await workspace.removeShownVersion();
	},
);

Then(
	/^only the (portrait|landscape) image is left, the (portrait|landscape) file is deleted, and nothing is offered to restore$/,
	async ({ page, ctx }, kept: ImageVariant, removed: ImageVariant) => {
		const removedFile = ctx.panelBefore?.image?.[removed]?.src ?? '';
		expect(removedFile).not.toBe('');
		await expect.poll(async () => (await panel1(page, ctx))?.image?.[removed]).toBeUndefined();
		const panel = await panel1(page, ctx);
		expect(panel?.image?.[kept]?.src).toBe(ctx.panelBefore?.image?.[kept]?.src);
		expect(panel?.previousImage).toEqual(ctx.panelBefore?.previousImage);
		await expect.poll(() => storedFiles(page)).not.toContain(removedFile);
		const workspace = new WorkspacePage(page);
		await expect(workspace.image).toBeVisible();
		await expect(workspace.stage.getByRole('button', { name: /restore/i })).toHaveCount(0);
	},
);

// REQ-279-3

When(
	/^I open panel 1 and (create|remove) the portrait image$/,
	async ({ page, ctx }, action: string) => {
		await remember(page, ctx);
		const workspace = await openPanel(page, ctx, 1);
		await workspace.pickVariant(VARIANT_TABS.portrait());
		if (action === 'create') {
			await workspace.startVariant('portrait');
		} else {
			await workspace.removeShownVersion();
		}
		await expect
			.poll(async () => Boolean((await panel1(page, ctx))?.image?.portrait))
			.toBe(action === 'create');
	},
);

Then(
	"panel 1's character crops are all new, the heads next to its lines are those crops, and the old crop files are deleted",
	async ({ page, ctx }) => {
		const before = ctx.before as Comic;
		const oldIds = new Set(before.panels[0]?.imageCropIds ?? []);
		const after = await stored(page, ctx);
		const newIds = after.panels[0]?.imageCropIds ?? [];
		expect(newIds.length).toBeGreaterThan(0);
		expect(newIds.filter((id) => oldIds.has(id))).toEqual([]);
		// Each character's crop of this panel is one of the new ones.
		const panelId = after.panels[0]?.id;
		const crops = after.characters.flatMap(({ images }) =>
			images.filter((image) => image.panelId === panelId).map(({ id }) => id),
		);
		expect([...crops].sort()).toEqual([...newIds].sort());
		const files = await storedFiles(page);
		for (const file of cropFiles(before)) {
			expect(files).not.toContain(file);
		}
		await expectHeads(page);
	},
);
