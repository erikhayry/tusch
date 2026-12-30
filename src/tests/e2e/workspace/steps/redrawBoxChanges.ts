// The image's versions, removing and Restore previous in the Redraw box, and the cover's own
// box (#803).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { ImageVariant } from '#lib/types/comic.ts';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { boxButton, coverOf, expectFocusNamed, openCover } from '../../covers';
import { activate, typeInto } from '../../keyboard';
import {
	escapeRegExp,
	filesOf,
	makeImage,
	openPanel,
	panelFiles,
	stored,
	VARIANT_TABS,
} from '../../panelImages';
import { control } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';
import { canvasCover, openWide } from '../canvas';
import { inBar, pressInBar } from '../toolbar';

Given('I generated an image for panel 1 twice', async ({ page, ctx }) => {
	await makeImage(page, ctx, 1);
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	await makeImage(page, ctx, 1);
});

/** Opens panel 1 and its Redraw box. */
async function openRedraw(page: Page, ctx: Ctx) {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.openBox();
	return workspace;
}

When('I open Redraw on panel 1', async ({ page, ctx }) => {
	await openRedraw(page, ctx);
});

When('I press it', async ({ page, ctx }) => {
	const create = new WorkspacePage(page).createVariant;
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	await activate(page, create);
});

Then('panel 1 has both versions', async ({ page, ctx }) => {
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.image, { timeout: 30_000 })
		.toMatchObject({ portrait: expect.anything(), landscape: expect.anything() });
});

When(
	/^I open Redraw on panel 1 and remove the (landscape|portrait) image and confirm$/,
	async ({ page, ctx }, removed: ImageVariant) => {
		const workspace = await openPanel(page, ctx, 1);
		ctx.panelBefore = (await stored(page, ctx)).panels[0];
		// "Remove this version" removes the version the stage shows.
		await workspace.pickVariant(VARIANT_TABS[removed]());
		await workspace.removeShownVersion();
	},
);

Then(
	/^panel 1 keeps its (portrait|landscape) image only, and the (landscape|portrait) file is deleted$/,
	async ({ page, ctx }, kept: ImageVariant, removed: ImageVariant) => {
		const removedFile = ctx.panelBefore?.image?.[removed]?.src ?? '';
		expect(removedFile).not.toBe('');
		await expect
			.poll(async () => (await stored(page, ctx)).panels[0]?.image?.[removed])
			.toBeUndefined();
		const image = (await stored(page, ctx)).panels[0]?.image;
		expect(image?.[kept]?.src).toBe(ctx.panelBefore?.image?.[kept]?.src);
		await expect.poll(() => storedFiles(page)).not.toContain(removedFile);
	},
);

// REQ-1080-1

When('I create its landscape image and it fails', async ({ page, ctx }) => {
	ctx.requests = await control(page, 'panelImage', { failFirst: Number.MAX_SAFE_INTEGER });
	ctx.card = 'panel';
	const workspace = await openPanel(page, ctx, 1);
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	await workspace.openBox();
	await activate(page, workspace.createVariant);
});

Then(
	'the status bar says "Couldn\'t generate the image", and panel 1 keeps the same portrait image',
	async ({ page, ctx }) => {
		await expect(activityCard(page, 'panel', 'failed')).toBeVisible({ timeout: 30_000 });
		const image = (await stored(page, ctx)).panels[0]?.image;
		expect(image?.portrait).toEqual(ctx.panelBefore?.image?.portrait);
		expect(image?.landscape).toBeUndefined();
	},
);

When('I open Redraw on panel 1 and press "Remove image" and confirm', async ({ page, ctx }) => {
	const workspace = await openRedraw(page, ctx);
	await workspace.removeWholeImage();
});

Then('panel 1 has no image, and focus is on "Next"', async ({ page, ctx }) => {
	await expect.poll(async () => (await stored(page, ctx)).panels[0]?.image).toBeUndefined();
	await expectFocusNamed(page, m.next());
});

When('I open Redraw on panel 1 and press "Restore previous"', async ({ page, ctx }) => {
	const workspace = await openRedraw(page, ctx);
	await activate(page, workspace.restore);
});

Then('panel 1 shows its earlier image, and focus is on "Next"', async ({ page, ctx }) => {
	await expect.poll(() => panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
	await expect(new WorkspacePage(page).image).toBeVisible();
	await expectFocusNamed(page, m.next());
});

When(
	/^I select the cover(?:, which has no image,)? and press "(Draw|Redraw)" in the bottom bar$/,
	async ({ page, ctx }, button: string) => {
		await openWide(page, ctx.comicUrl!);
		await activate(page, canvasCover(page));
		await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
		await pressInBar(page, inBar(page, button === 'Draw' ? m.draw() : m.redraw()));
	},
);

/** The box asks for an addition to `source`, which it shows and describes its field with (#983). */
async function expectAsksToAdd(page: Page, source: string) {
	const { box } = new WorkspacePage(page);
	await expect(box.getByText(source)).toBeVisible();
	const field = box.getByLabel(m.anythingToAdd(), { exact: true });
	await expect(field).toHaveAccessibleDescription(new RegExp(escapeRegExp(source)));
	await expect(box.getByLabel(m.whatShouldChange(), { exact: true })).toHaveCount(0);
}

Then(
	"the box shows panel 1's scene and asks if there is anything to add, not what should change",
	async ({ page, ctx }) => {
		await expectAsksToAdd(page, (await stored(page, ctx)).panels[0]!.visualDescription);
	},
);

Then(
	'the box says what the cover is drawn from and asks if there is anything to add',
	async ({ page }) => {
		await expectAsksToAdd(page, m.coverDrawnFrom());
	},
);

Then(
	'a "Redraw cover" box opens with "What should change?", "Redraw current" switched on, "Upload", "Remove image" and a "Redraw" button',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		const box = page.getByRole('dialog', { name: m.redrawCover(), exact: true });
		await expect(box).toBeVisible();
		await expect(workspace.instructions).toBeFocused();
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
		for (const name of [m.uploadImage(), m.removeImage()]) {
			await expect(box.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(workspace.send).toHaveText(m.redraw());
	},
);

When('I redraw it with the instruction {string}', async ({ page, ctx }, text: string) => {
	const workspace = new WorkspacePage(page);
	ctx.before = await stored(page, ctx);
	ctx.requests = await control(page, 'coverImage');
	await typeInto(page, workspace.instructions, text);
	await activate(page, workspace.send);
});

Then(
	'the cover shows the new image, and the box offers "Restore previous"',
	async ({ page, ctx }) => {
		const before = filesOf((ctx.before as { cover?: Parameters<typeof filesOf>[0] }).cover);
		await expect
			.poll(async () => filesOf(await coverOf(page, ctx)), { timeout: 30_000 })
			.not.toEqual(before);
		await expect(canvasCover(page).locator('img')).toBeVisible();
		await expect(await boxButton(page, m.restorePrevious())).toBeVisible();
	},
);

// REQ-1080-2

When(
	'I redraw the cover with "Redraw current" on and the instruction {string}',
	async ({ page, ctx }, text: string) => {
		const workspace = await openCover(page, ctx);
		ctx.requests = await control(page, 'coverImage');
		await workspace.openBox();
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
		await typeInto(page, workspace.instructions, text);
		ctx.typed = text;
		await activate(page, workspace.send);
	},
);

Then('the image request has the current cover and the instruction', async ({ ctx }) => {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	const body = JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		instructions?: string;
		image?: string;
		includeImage?: boolean;
	};
	expect(body.includeImage).toBe(true);
	expect(body.image).toMatch(/^data:image\//);
	expect(body.instructions).toContain(ctx.typed);
});
